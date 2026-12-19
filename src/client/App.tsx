import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import modernPlayersJson from '../../data/players-2023-2025.json';
import legendsPlayersJson from '../../data/legends.json';
import venuesJson from '../../data/venues.json';
import {
  advanceToNextLot,
  createAuctionState,
  finishAuctionAndEnsureLegalSquads,
  markTeamPassed,
  placeBid,
  recallUnsoldPlayer,
  tickAuctionCountdown,
} from '@shared/auctionEngine';
import {
  fastForwardCurrentLot,
  pickAIRecallCandidate,
  pickNextAIBidder,
  simulateFullAuction,
} from '@shared/aiManager';
import { DEFAULT_SETTINGS, FRANCHISES } from '@shared/constants';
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
} from '@shared/squadValidator';
import { createMatchState } from '@shared/matchEngine';
import {
  createTournamentState,
  recordCompletedMatchInTournament,
  simulateEntireTournament,
  simulateNextRound,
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
import { TeamSquadsModal } from './components/TeamSquadsModal';
import { TournamentHub } from './components/TournamentHub';
import { useAudioCue } from './hooks/useAudioCue';
import { useSocketRoom } from './hooks/useSocketRoom';

const initialPlayers: Player[] = [
  ...(modernPlayersJson as Player[]),
  ...(legendsPlayersJson as Player[]),
];
const venues: Venue[] = venuesJson as Venue[];

function buildAllAutoSquads(
  auctionState: AuctionState,
  playerMap: ReadonlyMap<string, Player>
): Record<FranchiseCode, SquadLineup> {
  const next = {} as Record<FranchiseCode, SquadLineup>;
  for (const f of FRANCHISES) {
    next[f.code] = autoBuildSquadLineup(
      f.code,
      auctionState.teams[f.code].roster,
      playerMap,
      auctionState.config.mode
    );
  }
  return next;
}

export const App: React.FC = () => {
  const [players, setPlayers] = useState<Player[]>(initialPlayers);
  const playerMap = useMemo(
    () => new Map(players.map((p) => [p.id, p])),
    [players]
  );

  // Load saved solo game once on mount
  const [savedGame, setSavedGame] = useState<SavedGameState | null>(() =>
    loadGameFromStorage()
  );

  const [view, setView] = useState<AppView>('menu');
  const [managerName, setManagerName] = useState<string>(
    () => savedGame?.managerName ?? 'Team Director'
  );
  const [userFranchise, setUserFranchise] = useState<FranchiseCode>(
    () => savedGame?.userFranchise ?? 'MI'
  );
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

  const { playCue } = useAudioCue(settings.soundEnabled);
  const soloRngRef = useRef(new SeededRNG(Date.now()));

  // Multiplayer Socket.IO hook
  const mp = useSocketRoom();
  const isMultiplayerView = view === 'multiplayer' && Boolean(mp.room);
  const activeAuction = isMultiplayerView && mp.room ? mp.room.auctionState : soloAuction;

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
              setSquads(buildAllAutoSquads(advanced, playerMap));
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
      setSquads(buildAllAutoSquads(mp.room.auctionState, playerMap));
      const myPart = mp.room.participants[mp.clientId];
      if (myPart?.franchise) {
        setUserFranchise(myPart.franchise);
      }
      setAuctionMode(mp.room.config.mode);
    }
  }, [mp.room, mp.clientId, view, playerMap]);

  const startSoloAuctionNow = useCallback(
    (mode: AuctionMode, timerSeconds: number) => {
      const seed = Math.floor(Math.random() * 1_000_000) + 1;
      soloRngRef.current = new SeededRNG(seed);
      const state = createAuctionState(
        { mode, timerSeconds, seed },
        {
          [userFranchise]: {
            franchise: userFranchise,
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
      setTrades([]);
      setTournament(null);
      setLiveMatch(null);
      setActiveFixtureId(null);
      setSetupModal(null);
      setView('auction');
    },
    [userFranchise, managerName, players]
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

  const handleSoloFastForwardLot = () => {
    if (!soloAuction || !soloAuction.currentPlayerId) return;
    const player = playerMap.get(soloAuction.currentPlayerId);
    if (!player) return;
    const next = fastForwardCurrentLot(soloAuction, player, playerMap, soloRngRef.current);
    playCue(next.phase === 'sold_reveal' ? 'sold' : 'unsold');
    setSoloAuction(next);
  };

  const handleSoloSkipAuction = () => {
    if (!soloAuction) return;
    const finished = simulateFullAuction(soloAuction, players, playerMap, soloRngRef.current);
    setSoloAuction(finished);
    setSquads(buildAllAutoSquads(finished, playerMap));
    playCue('sold');
  };

  const handleSoloAdvanceLot = () => {
    if (!soloAuction) return;
    const next = advanceToNextLot(soloAuction);
    if (next.phase === 'completed') {
      setSquads(buildAllAutoSquads(next, playerMap));
    }
    setSoloAuction(next);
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
      const anyEmpty = FRANCHISES.some((f) => squads[f.code].playingXI.length === 0);
      if (anyEmpty) {
        setSquads(buildAllAutoSquads(source, playerMap));
      }
    }
    setView('squads');
  };

  const handleProposeTrade = (
    proposal: Omit<TradeProposal, 'id' | 'status'>
  ): { accepted: boolean; reason: string } => {
    if (!soloAuction) return { accepted: false, reason: 'No active squads.' };
    const full: TradeProposal = {
      ...proposal,
      id: `tr_${Date.now()}`,
      status: 'pending',
    };
    const res = evaluateAndApplyTrade(full, soloAuction.teams, playerMap, soloAuction.config.mode);
    if (res.accepted && res.updatedTeams) {
      const nextAuction: AuctionState = { ...soloAuction, teams: res.updatedTeams };
      setSoloAuction(nextAuction);
      setSquads((prev) => ({
        ...prev,
        [proposal.fromFranchise]: autoBuildSquadLineup(
          proposal.fromFranchise,
          res.updatedTeams![proposal.fromFranchise].roster,
          playerMap,
          soloAuction.config.mode
        ),
        [proposal.toFranchise]: autoBuildSquadLineup(
          proposal.toFranchise,
          res.updatedTeams![proposal.toFranchise].roster,
          playerMap,
          soloAuction.config.mode
        ),
      }));
      setTrades((prev) => [...prev, { ...full, status: 'accepted', reason: res.reason }]);
    } else {
      setTrades((prev) => [...prev, { ...full, status: 'rejected', reason: res.reason }]);
    }
    return { accepted: res.accepted, reason: res.reason };
  };

  const handleLaunchTournament = () => {
    if (!soloAuction) return;
    // Ensure all AI franchises have valid auto-built lineups
    const ensuredSquads = { ...squads };
    for (const f of FRANCHISES) {
      if (ensuredSquads[f.code].playingXI.length === 0) {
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
      seasonYear: settings.seasonRuleYear,
      seed: Math.floor(Math.random() * 1_000_000) + 1,
    });
    setTournament(newT);
    setView('tournament');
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
    <div className="min-h-dvh bg-[#0b0e13] text-slate-100">
      <Navbar
        currentView={view}
        onNavigate={(nextView) => {
          if (nextView === 'tournament' && !tournament && soloAuction?.phase === 'completed') {
            handleLaunchTournament();
          } else {
            setView(nextView);
          }
        }}
        managerName={managerName}
        userFranchise={userFranchise}
        auctionMode={activeAuction?.config.mode ?? 'mega'}
        hasAuction={Boolean(soloAuction)}
        hasTournament={Boolean(tournament)}
        isMultiplayer={Boolean(mp.room)}
        mpConnected={mp.connected}
        roomCode={mp.room?.roomCode}
      />

      <main id="content">
        {view === 'menu' && (
          <MainMenu
            managerName={managerName}
            onManagerNameChange={setManagerName}
            userFranchise={userFranchise}
            onSelectFranchise={setUserFranchise}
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
        )}

        {(view === 'auction' || view === 'multiplayer') && activeAuction && (
          <LiveAuction
            auctionState={activeAuction}
            userFranchise={userFranchise}
            playerMap={playerMap}
            isMultiplayer={isMultiplayerView}
            multiplayerRoom={mp.room}
            onSendChat={mp.sendChatMessage}
            clientId={mp.clientId}
            mpError={mp.error}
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
            onFastForwardLot={!isMultiplayerView ? handleSoloFastForwardLot : undefined}
            onSkipToComplete={!isMultiplayerView ? handleSoloSkipAuction : undefined}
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
            onSelectMpFranchise={(fc) => void mp.selectFranchise(fc)}
            onToggleMpReady={() => void mp.toggleReady()}
            onUpdateMpConfig={(u) => void mp.updateConfig(u)}
            onFillMpAI={() => void mp.fillAI()}
            onStartMpAuction={() => void mp.startAuction()}
            onReplaceDisconnectedAI={(fc) => void mp.replaceWithAI(fc)}
          />
        )}

        {view === 'squads' && soloAuction && (
          <SquadManager
            auctionState={soloAuction}
            userFranchise={userFranchise}
            squads={squads}
            trades={trades}
            playerMap={playerMap}
            onUpdateLineup={(fc, lineup) =>
              setSquads((prev) => ({ ...prev, [fc]: lineup }))
            }
            onProposeTrade={handleProposeTrade}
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
            onSimulateMatch={(fixtureId) =>
              setTournament((prev) =>
                prev
                  ? simulateSingleFixture(prev, fixtureId, squads, venues, playerMap)
                  : prev
              )
            }
            onSimulateRound={() =>
              setTournament((prev) =>
                prev ? simulateNextRound(prev, squads, venues, playerMap) : prev
              )
            }
            onSimulateSeason={() =>
              setTournament((prev) =>
                prev
                  ? simulateEntireTournament(prev, squads, venues, playerMap)
                  : prev
              )
            }
            onWatchMatch={handleWatchFixture}
            onStartNewTournament={handleLaunchTournament}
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
