import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import modernPlayersJson from '../../data/players-2023-2025.json';
import legendsPlayersJson from '../../data/legends.json';
import referencePlayerList from '../../data/reference-player-list.json';
import { buildReferencePool } from '@shared/referencePlayers';
import venuesJson from '../../data/venues.json';
import {
  advanceToNextLot,
  createAuctionState,
  getOverseasCount,
  finishAuctionAndEnsureLegalSquads,
  markTeamPassed,
  placeBid,
  recallUnsoldPlayer,
  tickAuctionCountdown,
} from '@shared/auctionEngine';
import {
  pickAIRecallCandidate,
  pickNextAIBidder,
} from '@shared/aiManager';
import { AUCTION_MODE_RULES, DEFAULT_SETTINGS, FRANCHISES } from '@shared/constants';
import { findVenueById } from '@shared/playerDb';
import { SeededRNG } from '@shared/rng';
import {
  clearSavedGame,
  createEmptySquads,
  loadGameFromStorage,
  saveGameToStorage,
} from '@shared/saveSystem';
import {
  autoBuildSquadLineup,
  evaluateAndApplyTrade,
  evaluateBotTradeDecision,
} from '@shared/squadValidator';
import { createMatchState } from '@shared/matchEngine';
import {
  createTournamentState,
  recordCompletedMatchInTournament,
  simulateLeagueStage,
  simulateSingleFixture,
} from '@shared/tournamentEngine';
import type {
  AuctionMode,
  AuctionState,
  BallEvent,
  FranchiseCode,
  MatchState,
  Player,
  SavedGameState,
  SquadLineup,
  TournamentFixture,
  TournamentState,
  TradeProposal,
  UserSettings,
  Venue,
} from '@shared/types';
import { AuctionSetupModal, type SetupModalKind } from './components/AuctionSetupModal';
import { ConfirmDialog } from './components/ConfirmDialog';
import { HowToPlayView } from './components/HowToPlayView';
import { LiveAuction } from './components/LiveAuction';
import { MainMenu } from './components/MainMenu';
import { MatchViewer } from './components/MatchViewer';
import { Navbar, type AppView } from './components/Navbar';
import { PlayerDatabaseView } from './components/PlayerDatabaseView';
import { PlayerDetailModal } from './components/PlayerDetailModal';
import { SettingsView } from './components/SettingsView';
import { SquadManager } from './components/SquadManager';
import { PostAuctionRoomControls } from './components/PostAuctionRoomControls';
import { TeamSquadsModal } from './components/TeamSquadsModal';
import { TournamentHub } from './components/TournamentHub';
import { useAudioCue } from './hooks/useAudioCue';
import { useAuctionAnnouncer } from './hooks/useAuctionAnnouncer';
import { useSocketRoom } from './hooks/useSocketRoom';

const initialPlayers: Player[] = [
  ...buildReferencePool(referencePlayerList[0], modernPlayersJson as Player[], 'modern'),
  ...buildReferencePool(referencePlayerList[1], legendsPlayersJson as Player[], 'legends'),
];
const venues: Venue[] = venuesJson as Venue[];

function buildAllAutoSquads(
  auctionState: AuctionState,
  playerMap: ReadonlyMap<string, Player>
): Record<FranchiseCode, SquadLineup> {
  const next = {} as Record<FranchiseCode, SquadLineup>;
  const empty = createEmptySquads();
  for (const f of FRANCHISES) {
    next[f.code] = auctionState.teams[f.code].isAI
      ? autoBuildSquadLineup(f.code, auctionState.teams[f.code].roster, playerMap, auctionState.config.mode)
      : empty[f.code];
  }
  return next;
}

function rebaseLineupAfterTrade(lineup: SquadLineup, outgoingId: string, incomingId: string, roster: SquadLineup['playingXI']): SquadLineup {
  const rosterIds = new Set(roster);
  const replace = (id: string | null) => id === outgoingId ? incomingId : id;
  return {
    ...lineup,
    playingXI: lineup.playingXI.map((id) => id === outgoingId ? incomingId : id).filter((id) => rosterIds.has(id)),
    playingSlots: lineup.playingSlots?.map((id) => id === outgoingId ? incomingId : id),
    captainId: replace(lineup.captainId),
    viceCaptainId: replace(lineup.viceCaptainId),
    wicketkeeperId: replace(lineup.wicketkeeperId),
    impactPool: lineup.impactPool.filter((id) => id !== outgoingId),
    powerplayBowlers: lineup.powerplayBowlers.filter((id) => id !== outgoingId),
    deathBowlers: lineup.deathBowlers.filter((id) => id !== outgoingId),
    bowlingOrderPlan: lineup.bowlingOrderPlan.filter((id) => id !== outgoingId),
  };
}

export const App: React.FC = () => {
  const [players, setPlayers] = useState<Player[]>(initialPlayers);
  const playerMap = useMemo(
    () => new Map([...modernPlayersJson as Player[], ...legendsPlayersJson as Player[], ...players].map((p) => [p.id, p])),
    [players]
  );

  // Load saved solo game once on mount
  const [savedGame, setSavedGame] = useState<SavedGameState | null>(() =>
    loadGameFromStorage()
  );

  const [view, setView] = useState<AppView>('menu');
  const [initialSquadPage, setInitialSquadPage] = useState<'trading' | 'squads'>('trading');
  const [confirmEndTournamentOpen, setConfirmEndTournamentOpen] = useState(false);
  useEffect(() => { window.scrollTo({ top: 0, left: 0 }); }, [view]);
  const [managerName, setManagerName] = useState<string>(
    () => savedGame?.managerName ?? 'Team Director'
  );
  const [userFranchise, setUserFranchise] = useState<FranchiseCode>(
    () => savedGame?.userFranchise ?? 'MI'
  );
  const [homeFranchise, setHomeFranchise] = useState<FranchiseCode>(() => {
    try {
      const saved = window.localStorage.getItem('vitbpl_home_franchise');
      return FRANCHISES.find(f => f.code === saved)?.code ?? savedGame?.userFranchise ?? 'MI';
    } catch { return savedGame?.userFranchise ?? 'MI'; }
  });
  const selectHomeFranchise = (code: FranchiseCode) => {
    setHomeFranchise(code);
    try { window.localStorage.setItem('vitbpl_home_franchise', code); } catch { /* Storage may be unavailable. */ }
  };
  const [auctionMode, setAuctionMode] = useState<AuctionMode>(
    () => savedGame?.auctionMode ?? 'mega'
  );
  const [settings, setSettings] = useState<UserSettings>(
    () => savedGame?.settings ?? { ...DEFAULT_SETTINGS }
  );

  // Core solo simulation state
  const [soloAuction, setSoloAuction] = useState<AuctionState | null>(
    () => savedGame?.auctionState ?? null
  );
  const [squads, setSquads] = useState<Record<FranchiseCode, SquadLineup>>(
    () => savedGame?.squads ?? createEmptySquads()
  );
  const [trades, setTrades] = useState<TradeProposal[]>(
    () => savedGame?.trades ?? []
  );
  const [localConfirmedSquads, setLocalConfirmedSquads] = useState<FranchiseCode[]>([]);
  const [tournament, setTournament] = useState<TournamentState | null>(
    () => savedGame?.tournament ?? null
  );

  // Live Match Viewer state
  const [activeFixtureId, setActiveFixtureId] = useState<string | null>(null);
  const [liveMatch, setLiveMatch] = useState<MatchState | null>(null);

  // Modals & Dialogs
  const [setupModal, setSetupModal] = useState<SetupModalKind>(null);
  const [inspectPlayer, setInspectPlayer] = useState<Player | null>(null);
  const [teamSquadsModalOpen, setTeamSquadsModalOpen] = useState(false);
  const [teamSquadsInitial, setTeamSquadsInitial] = useState<FranchiseCode>('MI');
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [confirmNewSolo, setConfirmNewSolo] = useState<{
    mode: AuctionMode;
    timerSeconds: number;
  } | null>(null);

  const { playCue } = useAudioCue(settings.soundEnabled, settings.unsoldSoundEnabled ?? true);
  const soloRngRef = useRef(new SeededRNG(Date.now()));

  // Multiplayer Socket.IO hook
  const mp = useSocketRoom();
  const dismissMpError = useCallback(() => mp.setError(null), [mp.setError]);
  const isMultiplayerView = view === 'multiplayer' && Boolean(mp.room);
  useEffect(() => {
    if (view === 'multiplayer' && !mp.room) setView('menu');
  }, [view, mp.room]);
  const activeAuction = isMultiplayerView && mp.room ? mp.room.auctionState : soloAuction;
  const announcer = useAuctionAnnouncer(
    view === 'auction' || view === 'multiplayer' ? activeAuction : null,
    playerMap,
    Boolean(settings.announcerEnabled),
    settings.announcerVoiceURI,
    settings.announcerRate,
    settings.announcerFinalCall ?? true,
  );

  // Support invite URL ?room=CODE
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room');
    if (code) {
      void mp.refreshRoomsList();
      setSetupModal('join_room');
    }
  }, [mp.refreshRoomsList]);

  // Auto-save solo game progress
  useEffect(() => {
    if (!settings.autoSaveEnabled) return;
    if (!soloAuction && !tournament) return;
    const payload: SavedGameState = {
      version: 1,
      savedAt: new Date().toISOString(),
      managerName,
      userFranchise,
      auctionMode,
      auctionState: soloAuction,
      squads,
      trades,
      tournament,
      settings,
    };
    saveGameToStorage(payload);
    setSavedGame(payload);
  }, [
    settings,
    soloAuction,
    tournament,
    managerName,
    userFranchise,
    auctionMode,
    squads,
    trades,
  ]);

  // Solo auction real-time countdown & AI bidding loop
  useEffect(() => {
    if (view !== 'auction' || !soloAuction) return;
    if (soloAuction.phase === 'completed' || soloAuction.phase === 'lobby' || soloAuction.isPaused) {
      return;
    }

    const timer = setInterval(() => {
      setSoloAuction((prev) => {
        if (!prev || prev.isPaused || prev.phase === 'completed') return prev;

        if (prev.phase === 'bidding' && prev.currentPlayerId) {
          const activePlayer = playerMap.get(prev.currentPlayerId);
          if (!activePlayer) return prev;

          // Tick timer by 1s
          let next = tickAuctionCountdown(prev, 1, activePlayer);

          // If still bidding, let one AI bid at believable intervals
          if (next.phase === 'bidding' && next.countdownRemaining >= 2) {
            const shouldCheckAI = soloRngRef.current.next() < 0.62;
            if (shouldCheckAI) {
              const cand = pickNextAIBidder(next, activePlayer, playerMap, soloRngRef.current);
              if (cand) {
                const res = placeBid(next, cand.franchise, activePlayer, playerMap);
                if (res.accepted) {
                  next = res.state;
                  playCue('bid');
                }
              }
            }
          } else if (next.phase === 'sold_reveal') {
            playCue('sold');
          } else if (next.phase === 'unsold_reveal') {
            playCue('unsold');
          }
          return next;
        }

        if (prev.phase === 'sold_reveal' || prev.phase === 'unsold_reveal') {
          const elapsed = prev.lastResolution ? Date.now() - prev.lastResolution.timestamp : 0;
          if (elapsed >= 2200) {
            const advanced = advanceToNextLot(prev);
            if (advanced.phase === 'completed') {
              const finished = finishAuctionAndEnsureLegalSquads(advanced, players, playerMap);
              setSquads(buildAllAutoSquads(finished, playerMap));
              return finished;
            }
            return advanced;
          }
          return prev;
        }

        if (prev.phase === 'recall_selection') {
          const aiRecall = pickAIRecallCandidate(prev, playerMap);
          if (aiRecall) {
            const res = recallUnsoldPlayer(prev, aiRecall.franchise, aiRecall.playerId);
            if (res.accepted) return res.state;
          }
        }

        return prev;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [view, soloAuction?.phase, soloAuction?.isPaused, playerMap, playCue]);

  // Sync completed multiplayer auction into squads so users can manage XI & play tournament
  useEffect(() => {
    if (mp.room && mp.room.auctionState.phase === 'completed' && view === 'multiplayer') {
      setSoloAuction(mp.room.auctionState);
      setSquads(mp.room.squads);
      setTrades(mp.room.trades ?? []);
      setTournament(mp.room.tournament ?? null);
      const myPart = mp.room.participants[mp.clientId];
      if (myPart?.franchise) {
        setUserFranchise(myPart.franchise);
      }
      setAuctionMode(mp.room.config.mode);
      setInitialSquadPage('trading');
      setView('squads');
    }
  }, [mp.room, mp.clientId, view]);

  useEffect(() => {
    if (!mp.room && soloAuction?.phase === 'completed' && view === 'auction') {
      setInitialSquadPage('trading');
      setView('squads');
    }
  }, [mp.room, soloAuction?.phase, view]);

  useEffect(() => {
    if (!mp.room || mp.room.auctionState.phase !== 'completed' || (view !== 'squads' && view !== 'tournament')) return;
    const remote = mp.room.auctionState;
    setSoloAuction(remote);
    setSquads(mp.room.squads);
    setTrades(mp.room.trades ?? []);
    setTournament(mp.room.tournament ?? null);
    if (mp.room.tournament && view === 'squads') setView('tournament');
    if (!mp.room.tournament && view === 'tournament') setView('squads');
    const assigned = mp.room.participants[mp.clientId]?.franchise;
    if (assigned) setUserFranchise(assigned);
  }, [mp.room, mp.clientId, view]);

  const startSoloAuctionNow = useCallback(
    (mode: AuctionMode, timerSeconds: number) => {
      const seed = Math.floor(Math.random() * 1_000_000) + 1;
      setUserFranchise(homeFranchise);
      soloRngRef.current = new SeededRNG(seed);
      const state = createAuctionState(
        { mode, timerSeconds, seed },
        {
          [homeFranchise]: {
            franchise: homeFranchise,
            managerName: managerName.trim() || 'Team Director',
            isAI: false,
            isConnected: true,
            isReady: true,
          },
        },
        players
      );
      setAuctionMode(mode);
      setSoloAuction(state);
      setSquads(createEmptySquads());
      setLocalConfirmedSquads([]);
      setTrades([]);
      setTournament(null);
      setLiveMatch(null);
      setActiveFixtureId(null);
      setSetupModal(null);
      setView('auction');
    },
    [homeFranchise, managerName, players]
  );

  const handleRequestStartSolo = (mode: AuctionMode, timerSeconds: number) => {
    if (soloAuction && soloAuction.phase !== 'completed') {
      setSetupModal(null);
      setConfirmNewSolo({ mode, timerSeconds });
    } else {
      startSoloAuctionNow(mode, timerSeconds);
    }
  };

  const handleCreateMpRoom = async (mode: AuctionMode, timerSeconds: number) => {
    const res = await mp.createRoom({
      managerName: managerName.trim() || 'Team Director',
      franchise: userFranchise,
      mode,
      timerSeconds,
    });
    if (res.ok) {
      setSetupModal(null);
      setView('multiplayer');
    }
  };

  const handleJoinMpRoom = async (roomCode: string) => {
    const res = await mp.joinRoom(roomCode, managerName.trim() || 'Team Director');
    if (res.ok) {
      setSetupModal(null);
      setView('multiplayer');
    }
  };

  const handleSoloPlaceBid = () => {
    if (!soloAuction || !soloAuction.currentPlayerId) return;
    const player = playerMap.get(soloAuction.currentPlayerId);
    if (!player) return;
    const res = placeBid(soloAuction, userFranchise, player, playerMap);
    if (res.accepted) {
      setSoloAuction(res.state);
      playCue('bid');
    }
  };

  const handleSoloPass = () => {
    if (!soloAuction) return;
    setSoloAuction(markTeamPassed(soloAuction, userFranchise));
  };


  const handleSoloAdvanceLot = () => {
    if (!soloAuction) return;
    const next = advanceToNextLot(soloAuction);
    if (next.phase === 'completed') {
      const finished = finishAuctionAndEnsureLegalSquads(next, players, playerMap);
      setSquads(buildAllAutoSquads(finished, playerMap));
      setSoloAuction(finished);
    } else setSoloAuction(next);
  };

  const handleSoloRecall = (playerId: string) => {
    if (!soloAuction) return;
    const res = recallUnsoldPlayer(soloAuction, userFranchise, playerId);
    if (res.accepted) setSoloAuction(res.state);
  };

  const handleSoloFinishRecalls = () => {
    if (!soloAuction) return;
    const finished = finishAuctionAndEnsureLegalSquads(soloAuction, players, playerMap);
    setSoloAuction(finished);
    setSquads(buildAllAutoSquads(finished, playerMap));
  };

  const handleProceedToSquads = () => {
    const source = isMultiplayerView && mp.room ? mp.room.auctionState : soloAuction;
    if (source) {
      setSoloAuction(source);
      if (isMultiplayerView && mp.room) {
        setSquads(mp.room.squads);
        setTrades(mp.room.trades ?? []);
      } else {
        const missingAI = FRANCHISES.some((f) => source.teams[f.code].isAI && squads[f.code].playingXI.length === 0);
        if (missingAI) {
          const autoSquads = buildAllAutoSquads(source, playerMap);
          setSquads((prev) => Object.fromEntries(FRANCHISES.map((f) => [f.code,
            source.teams[f.code].isAI && prev[f.code].playingXI.length === 0 ? autoSquads[f.code] : prev[f.code]
          ])) as Record<FranchiseCode, SquadLineup>);
        }
      }
    }
    setView('squads');
  };

  const handleSignFreeAgent = (playerId: string): string => {
    if (!soloAuction || !soloAuction.unsoldIds.includes(playerId)) return 'Player is unavailable.';
    const player = playerMap.get(playerId);
    const team = soloAuction.teams[userFranchise];
    const rules = AUCTION_MODE_RULES[soloAuction.config.mode];
    if (!player || team.roster.length >= rules.maxSquad ||
      (player.isOverseas && getOverseasCount(team, playerMap) >= rules.maxOverseasSquad) ||
      team.purseLakhs < player.basePriceLakhs) return 'Squad, overseas or purse limit reached.';
    const roster = [...team.roster, { playerId, purchasePriceLakhs: player.basePriceLakhs,
      acquiredVia: 'recall' as const, setCategory: player.auctionSet }];
    setSoloAuction({ ...soloAuction, teams: { ...soloAuction.teams, [userFranchise]: {
      ...team, roster, purseLakhs: team.purseLakhs - player.basePriceLakhs } },
      unsoldIds: soloAuction.unsoldIds.filter(id => id !== playerId),
      soldPlayerIds: [...soloAuction.soldPlayerIds, playerId] });
    setSquads(prev => ({ ...prev, [userFranchise]: autoBuildSquadLineup(userFranchise, roster, playerMap, soloAuction.config.mode) }));
    return `${player.name} signed.`;
  };

  const handleProposeTrade = (
    proposal: Omit<TradeProposal, 'id' | 'status'>
  ): { accepted: boolean; reason: string } => {
    if (!soloAuction) return { accepted: false, reason: 'No active squads.' };
    const full: TradeProposal = {
      ...proposal,
      id: `tr_${Date.now()}`,
      status: 'pending',
      reason: 'Awaiting the receiving team’s decision.',
    };
    if (soloAuction.teams[proposal.toFranchise].isAI) {
      const decision = evaluateBotTradeDecision(full, soloAuction.teams, playerMap, soloAuction.config.mode);
      if (decision.accepted && decision.updatedTeams) {
        setSoloAuction({ ...soloAuction, teams: decision.updatedTeams });
        setSquads((prev) => ({
          ...prev,
          [proposal.fromFranchise]: rebaseLineupAfterTrade(prev[proposal.fromFranchise], proposal.offeredPlayerId, proposal.requestedPlayerId,
            decision.updatedTeams![proposal.fromFranchise].roster.map((entry) => entry.playerId)),
          [proposal.toFranchise]: rebaseLineupAfterTrade(prev[proposal.toFranchise], proposal.requestedPlayerId, proposal.offeredPlayerId,
            decision.updatedTeams![proposal.toFranchise].roster.map((entry) => entry.playerId)),
        }));
        setTrades((prev) => [...prev, { ...full, status: 'accepted', reason: decision.reason }]);
      } else {
        setTrades((prev) => [...prev, { ...full, status: 'rejected', reason: decision.reason }]);
      }
      return { accepted: true, reason: decision.reason };
    }
    setTrades((prev) => [...prev, full]);
    return { accepted: true, reason: 'Trade proposal sent. The receiving team can accept or decline it.' };
  };

  const handleResolveTrade = (tradeId: string, decision: 'accepted' | 'rejected') => {
    if (!soloAuction) return;
    const proposal = trades.find((trade) => trade.id === tradeId && trade.status === 'pending');
    if (!proposal) return;
    if (decision === 'rejected') {
      setTrades((prev) => prev.map((trade) => trade.id === tradeId
        ? { ...trade, status: 'rejected', reason: 'Declined by the receiving team.' }
        : trade));
      return;
    }
    const res = evaluateAndApplyTrade(proposal, soloAuction.teams, playerMap, soloAuction.config.mode);
    if (res.accepted && res.updatedTeams) {
      const updatedTeams = res.updatedTeams;
      const nextAuction: AuctionState = { ...soloAuction, teams: updatedTeams };
      setSoloAuction(nextAuction);
      setSquads((prev) => ({
        ...prev,
        [proposal.fromFranchise]: rebaseLineupAfterTrade(prev[proposal.fromFranchise], proposal.offeredPlayerId,
          proposal.requestedPlayerId, updatedTeams[proposal.fromFranchise].roster.map((entry) => entry.playerId)),
        [proposal.toFranchise]: rebaseLineupAfterTrade(prev[proposal.toFranchise], proposal.requestedPlayerId,
          proposal.offeredPlayerId, updatedTeams[proposal.toFranchise].roster.map((entry) => entry.playerId)),
      }));
      setTrades((prev) => prev.map((trade) => trade.id === tradeId
        ? { ...trade, status: 'accepted', reason: res.reason }
        : trade));
    } else {
      setTrades((prev) => prev.map((trade) => trade.id === tradeId
        ? { ...trade, status: 'rejected', reason: `Cannot complete trade: ${res.reason}` }
        : trade));
    }
  };

  const handleLaunchTournament = () => {
    if (mp.room?.auctionState.phase === 'completed') {
      void mp.startTournament().then((result) => { if (result?.ok) setView('tournament'); });
      return;
    }
    if (!soloAuction || FRANCHISES.filter(f => !soloAuction.teams[f.code].isExcluded).length < 4) return;
    if (!localConfirmedSquads.includes(userFranchise)) return;
    // Ensure all AI franchises have valid auto-built lineups
    const ensuredSquads = { ...squads };
    for (const f of FRANCHISES) {
      if (soloAuction.teams[f.code].isAI && ensuredSquads[f.code].playingXI.length === 0) {
        ensuredSquads[f.code] = autoBuildSquadLineup(
          f.code,
          soloAuction.teams[f.code].roster,
          playerMap,
          soloAuction.config.mode
        );
      }
    }
    setSquads(ensuredSquads);

    const newT = createTournamentState({
      id: `season_${Date.now()}`,
      mode: soloAuction.config.mode,
      franchises: FRANCHISES.filter(f => !soloAuction.teams[f.code].isExcluded).map(f => f.code),
      seasonYear: settings.seasonRuleYear,
      seed: Math.floor(Math.random() * 1_000_000) + 1,
    });
    setTournament(newT);
    setView('tournament');
  };

  const handleEndTournament = () => {
    if (mp.room?.auctionState.phase === 'completed') {
      void mp.endTournament().then((result) => {
        if (result?.ok) {
          setLiveMatch(null);
          setActiveFixtureId(null);
          setConfirmEndTournamentOpen(false);
          setInitialSquadPage('squads');
          setView('squads');
        }
      });
      return;
    }
    setTournament(null);
    setLiveMatch(null);
    setActiveFixtureId(null);
    setSquads(createEmptySquads());
    setLocalConfirmedSquads([]);
    setInitialSquadPage('squads');
    setConfirmEndTournamentOpen(false);
    setView('squads');
  };

  const handleWatchFixture = (fixture: TournamentFixture) => {
    if (!fixture.homeTeam || !fixture.awayTeam) return;
    if (fixture.matchState) {
      setActiveFixtureId(fixture.id);
      setLiveMatch(fixture.matchState);
      setView('match');
      return;
    }
    if (!tournament) return;
    const venue = findVenueById(venues, fixture.venueId);
    const stageLabel =
      fixture.stage === 'league'
        ? `Match ${fixture.matchNumber}`
        : fixture.stage === 'qualifier1'
        ? 'Qualifier 1'
        : fixture.stage === 'eliminator'
        ? 'Eliminator'
        : fixture.stage === 'qualifier2'
        ? 'Qualifier 2'
        : 'Grand Final';

    const match = createMatchState({
      id: fixture.id,
      mode: tournament.mode,
      roundLabel: stageLabel,
      homeTeam: fixture.homeTeam,
      awayTeam: fixture.awayTeam,
      venue,
      isNightMatch: fixture.isNightMatch,
      seasonRuleYear: tournament.seasonYear,
      lineups: squads,
      playerMap,
      seed: tournament.seed ^ (fixture.matchNumber * 7919),
    });
    setActiveFixtureId(fixture.id);
    setLiveMatch(match);
    setView('match');
  };

  const handleBallCue = useCallback(
    (ball: BallEvent) => {
      if (ball.isWicket) playCue('wicket');
      else if (ball.outcome === 'four' || ball.outcome === 'six') playCue('boundary');
    },
    [playCue]
  );

  const handleResetSaveConfirmed = () => {
    clearSavedGame();
    setSavedGame(null);
    setSoloAuction(null);
    setSquads(createEmptySquads());
    setTrades([]);
    setTournament(null);
    setLiveMatch(null);
    setActiveFixtureId(null);
    setConfirmResetOpen(false);
    setView('menu');
  };

  const handleContinueSaved = () => {
    const loaded = loadGameFromStorage();
    if (!loaded) return;
    setManagerName(loaded.managerName);
    setUserFranchise(loaded.userFranchise);
    setAuctionMode(loaded.auctionMode);
    setSoloAuction(loaded.auctionState);
    setSquads(loaded.squads);
    setTrades(loaded.trades);
    setTournament(loaded.tournament);
    setSettings(loaded.settings);
    if (loaded.tournament) setView('tournament');
    else if (loaded.auctionState?.phase === 'completed') setView('squads');
    else if (loaded.auctionState) setView('auction');
  };

  const activeVenue = liveMatch
    ? findVenueById(venues, liveMatch.conditions.venueId)
    : venues[0];

  return (
    <div className="app-shell min-h-dvh bg-[#0b0e13] text-slate-100" data-view={view}>
      {!((view === 'auction' || view === 'multiplayer') && activeAuction && activeAuction.phase !== 'lobby') && <Navbar
        onPlay={mode => { if (mode) setAuctionMode(mode); setView('menu'); setSetupModal('create_room'); }}
        currentView={view}
        onNavigate={(nextView) => {
          if (nextView === 'tournament' && !tournament && soloAuction?.phase === 'completed') {
            handleLaunchTournament();
          } else {
            setView(nextView);
          }
        }}
        managerName={managerName}
        homeFranchise={homeFranchise}
        onSelectHomeFranchise={selectHomeFranchise}
        auctionMode={activeAuction?.config.mode ?? 'mega'}
        hasAuction={Boolean(soloAuction)}
        hasTournament={Boolean(tournament)}
        isMultiplayer={Boolean(mp.room)}
        mpConnected={mp.connected}
        roomCode={mp.room?.roomCode}
      />}

      <main id="content">
        {view === 'menu' && (
          <>
          {mp.error && <div className="room-notice" role="alert">{mp.error} <button type="button" onClick={() => mp.setError(null)}>Dismiss</button></div>}
          <MainMenu
            onSelectMode={setAuctionMode}
            managerName={managerName}
            onManagerNameChange={setManagerName}
            savedGame={savedGame}
            onCreateAuction={() => {
              mp.setError(null);
              setSetupModal('create_room');
            }}
            onJoinAuction={() => {
              mp.setError(null);
              void mp.refreshRoomsList();
              setSetupModal('join_room');
            }}
            onPlaySolo={() => setSetupModal('solo')}
            onContinueSaved={handleContinueSaved}
            onResetSave={() => setConfirmResetOpen(true)}
            onOpenDatabase={() => setView('database')}
            onOpenSquads={() => {
              if (soloAuction) setView('squads');
              else setSetupModal('solo');
            }}
            onOpenTournament={() => {
              if (tournament) setView('tournament');
              else if (soloAuction?.phase === 'completed') handleLaunchTournament();
              else setSetupModal('solo');
            }}
            onOpenHowToPlay={() => setView('howtoplay')}
            onOpenSettings={() => setView('settings')}
          />
          </>
        )}

        {(view === 'auction' || view === 'multiplayer') && activeAuction && (
          <LiveAuction
            settings={settings}
            onSettings={setSettings}
            onTimer={seconds => {
              if (isMultiplayerView) void mp.updateConfig({ timerSeconds: seconds });
              else setSoloAuction(prev => prev ? { ...prev, config: { ...prev.config, timerSeconds: seconds } } : prev);
            }}
            onEnd={() => {
              if (isMultiplayerView) void mp.completeAuction();
              else handleSoloFinishRecalls();
            }}
            onDeleteRoom={isMultiplayerView && mp.room ? () => {
              if (window.confirm('Close this auction room for everyone? Its record will be archived.')) {
                void mp.deleteRoom(mp.room!.roomCode);
              }
            } : undefined}
            announcerEnabled={Boolean(settings.announcerEnabled)}
            onToggleAnnouncer={() => {
              setSettings(s => ({ ...s, announcerEnabled: !s.announcerEnabled }));
              if (!settings.announcerEnabled) announcer.preview();
            }}
            auctionState={activeAuction}
            userFranchise={userFranchise}
            playerMap={playerMap}
            isMultiplayer={isMultiplayerView}
            multiplayerRoom={mp.room}
            onSendChat={mp.sendChatMessage}
            clientId={mp.clientId}
            mpError={mp.error}
            onDismissMpError={dismissMpError}
            onPlaceBid={() => {
              if (isMultiplayerView) {
                void mp.placeMultiplayerBid();
                playCue('bid');
              } else {
                handleSoloPlaceBid();
              }
            }}
            onPass={() => {
              if (isMultiplayerView) void mp.passLot();
              else handleSoloPass();
            }}
            onTogglePause={() => {
              if (isMultiplayerView) void mp.togglePause();
              else
                setSoloAuction((prev) =>
                  prev ? { ...prev, isPaused: !prev.isPaused } : prev
                );
            }}
            onAdvanceLot={() => {
              if (isMultiplayerView) void mp.nextLot();
              else handleSoloAdvanceLot();
            }}
            onRecallPlayer={(pid) => {
              if (isMultiplayerView) void mp.recallPlayer(pid);
              else handleSoloRecall(pid);
            }}
            onFinishRecalls={() => {
              if (isMultiplayerView) void mp.completeAuction();
              else handleSoloFinishRecalls();
            }}
            onInspectPlayer={(p) => setInspectPlayer(p)}
            onOpenTeamSquads={(fc) => {
              setTeamSquadsInitial(fc ?? userFranchise);
              setTeamSquadsModalOpen(true);
            }}
            onProceedToSquads={handleProceedToSquads}
            onSetMpFranchises={codes => void mp.setFranchises(codes)}
            onSelectMpFranchise={(fc) => void mp.selectFranchise(fc)}
            onToggleMpReady={() => void mp.toggleReady()}
            onUpdateMpConfig={(u) => void mp.updateConfig(u)}
            onFillMpAI={() => void mp.fillAI()}
            onStartMpAuction={() => void mp.startAuction()}
            onReplaceDisconnectedAI={(fc) => void mp.replaceWithAI(fc)}
            onKickParticipant={id => void mp.kickParticipant(id)}
            onRemoveBot={fc => void mp.removeBot(fc)}
          />
        )}

        {mp.room?.auctionState.phase === 'completed' && (view === 'squads' || view === 'tournament') &&
          <PostAuctionRoomControls room={mp.room} clientId={mp.clientId}
            onKick={id => void mp.kickParticipant(id)} onRemoveBot={code => void mp.removeBot(code)} onSetTeams={codes => void mp.setFranchises(codes)}
            allowTeamRemoval={view === 'squads'} />}
        {view === 'squads' && mp.room?.auctionState.phase === 'completed' &&
          !mp.room.participants[mp.clientId]?.franchise &&
          <div className="post-room-controls" role="status">You are spectating. A team will be assigned when a bot seat becomes available.</div>}
        {view === 'squads' && soloAuction && (!mp.room || Boolean(mp.room.participants[mp.clientId]?.franchise)) && (
          <SquadManager
            initialPage={initialSquadPage}
            auctionState={soloAuction}
            userFranchise={userFranchise}
            squads={squads}
            trades={trades}
            playerMap={playerMap}
            onUpdateLineup={(fc, lineup) => {
              if (mp.room?.auctionState.phase === 'completed') void mp.updateSquad(lineup);
              else {
                setSquads((prev) => ({ ...prev, [fc]: lineup }));
                setLocalConfirmedSquads((prev) => prev.filter((code) => code !== fc));
              }
            }}
            onConfirmSquad={(fc) => {
              if (mp.room?.auctionState.phase === 'completed') void mp.confirmSquad();
              else setLocalConfirmedSquads((prev) => prev.includes(fc) ? prev : [...prev, fc]);
            }}
            confirmedSquads={mp.room?.confirmedSquads ?? localConfirmedSquads}
            isHost={!mp.room || mp.room.hostClientId === mp.clientId}
            tradingLocked={mp.room?.tradingLocked ?? false}
            onLockTrading={() => { if (mp.room) void mp.lockTrading(); }}
            allowBotTradeTargets
            onProposeTrade={(proposal) => {
              if (mp.room?.auctionState.phase === 'completed') {
                void mp.proposeTrade(proposal);
                return { accepted: true, reason: 'Trade proposal sent to the receiving team.' };
              }
              return handleProposeTrade(proposal);
            }}
            onResolveTrade={(tradeId, decision) => {
              if (mp.room?.auctionState.phase === 'completed') void mp.respondToTrade(tradeId, decision);
              else handleResolveTrade(tradeId, decision);
            }}
            onSignFreeAgent={handleSignFreeAgent}
            onInspectPlayer={(p) => setInspectPlayer(p)}
            onLaunchTournament={handleLaunchTournament}
          />
        )}

        {view === 'tournament' && tournament && (
          <TournamentHub
            tournament={tournament}
            userFranchise={userFranchise}
            venues={venues}
            playerMap={playerMap}
            isHost={!mp.room || mp.room.hostClientId === mp.clientId}
            onSimulateMatch={(fixtureId) => {
              if (mp.room?.auctionState.phase === 'completed') void mp.simulateFixture(fixtureId);
              else setTournament((prev) => prev ? simulateSingleFixture(prev, fixtureId, squads, venues, playerMap) : prev);
            }}
            onSimulateLeague={() => {
              if (mp.room?.auctionState.phase === 'completed') void mp.simulateLeague();
              else setTournament((prev) => prev ? simulateLeagueStage(prev, squads, venues, playerMap) : prev);
            }}
            onWatchMatch={handleWatchFixture}
            onStartNewTournament={handleLaunchTournament}
            onEndTournament={() => setConfirmEndTournamentOpen(true)}
          />
        )}

        {view === 'match' && liveMatch && (
          <MatchViewer
            match={liveMatch}
            venue={activeVenue}
            userFranchise={userFranchise}
            playerMap={playerMap}
            onMatchUpdate={(next) => setLiveMatch(next)}
            onMatchCompleteAndSave={(doneMatch) => {
              if (tournament && activeFixtureId) {
                setTournament((prev) =>
                  prev
                    ? recordCompletedMatchInTournament(
                        prev,
                        activeFixtureId,
                        doneMatch,
                        playerMap
                      )
                    : prev
                );
              }
            }}
            onBackToTournament={() => setView('tournament')}
            onBallCue={handleBallCue}
          />
        )}

        {view === 'database' && (
          <PlayerDatabaseView
            players={players}
            onPlayersUpdated={setPlayers}
            onInspectPlayer={(p) => setInspectPlayer(p)}
          />
        )}

        {view === 'howtoplay' && <HowToPlayView onBack={() => setView('menu')} />}

        {view === 'settings' && (
          <SettingsView
            settings={settings}
            onUpdateSettings={setSettings}
            onRequestResetSave={() => setConfirmResetOpen(true)}
            onBack={() => setView('menu')}
          />
        )}
      </main>

      {/* Modals */}
      <AuctionSetupModal
        clientId={mp.clientId}
        onDeleteRoom={code => {
          if (window.confirm('Close this room for everyone? Its record will be archived.')) void mp.deleteRoom(code);
        }}
        kind={setupModal}
        defaultMode={auctionMode}
        defaultTimer={settings.defaultTimerSeconds}
        activeRooms={mp.activeRooms}
        roomHistory={mp.roomHistory}
        serverError={mp.error}
        onStartSolo={handleRequestStartSolo}
        onCreateRoom={handleCreateMpRoom}
        onJoinRoom={handleJoinMpRoom}
        onClose={() => setSetupModal(null)}
      />

      <PlayerDetailModal
        player={inspectPlayer}
        onClose={() => setInspectPlayer(null)}
      />

      <TeamSquadsModal
        open={teamSquadsModalOpen}
        auctionState={activeAuction}
        playerMap={playerMap}
        initialFranchise={teamSquadsInitial}
        onClose={() => setTeamSquadsModalOpen(false)}
      />

      <ConfirmDialog
        open={confirmResetOpen}
        title="Reset Saved Game?"
        message="This will permanently delete your saved solo auction, squads, trades, and tournament history from browser storage."
        confirmLabel="Delete Save"
        destructive
        onConfirm={handleResetSaveConfirmed}
        onCancel={() => setConfirmResetOpen(false)}
      />

      <ConfirmDialog
        open={confirmEndTournamentOpen}
        title="End Tournament and Build a New XI?"
        message="This will close the completed season and clear its fixtures, results, and awards. Your auction purchases stay. You’ll return to squad setup with a blank Playing XI to build for the next season."
        confirmLabel="End Tournament"
        destructive
        onConfirm={handleEndTournament}
        onCancel={() => setConfirmEndTournamentOpen(false)}
      />

      <ConfirmDialog
        open={Boolean(confirmNewSolo)}
        title="Start New Solo Auction?"
        message="You have an active solo auction in progress. Starting a new auction will replace your current solo progress."
        confirmLabel="Start New Auction"
        destructive
        onConfirm={() => {
          if (confirmNewSolo) {
            startSoloAuctionNow(confirmNewSolo.mode, confirmNewSolo.timerSeconds);
            setConfirmNewSolo(null);
          }
        }}
        onCancel={() => setConfirmNewSolo(null)}
      />
    </div>
  );
};

export default App;
