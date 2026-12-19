import { BOT_DIFFICULTIES, BOT_DIFFICULTY_DESCRIPTIONS } from '@shared/botDifficulty';
import { getPrimaryStats } from '@shared/primaryStats';
import { BidTimerSelect } from './BidTimerSelect';
import React, { useState } from 'react';
import {
  Check,
  ChevronDown, ChevronLeft, ChevronRight,
  Copy,
  Eye,
  List, Settings,
  Gavel,
  Pause,
  Play,
  RotateCcw,
  Users,
  WifiOff,
} from 'lucide-react';
import {
  canTeamBid,
  getMaxAllowableBidLakhs,
  getNextBidLakhs,
  getOverseasCount,
} from '@shared/auctionEngine';
import {
  AUCTION_MODE_RULES,
  FRANCHISES,
  FRANCHISE_MAP,
  formatCurrencyLakhs,
} from '@shared/constants';
import type {
  AuctionMode,
  BotDifficulty,
  AuctionState,
  FranchiseCode,
  MultiplayerRoomState,
  Player,
} from '@shared/types';
import { TeamBadge } from './TeamBadge';
import { PlayerPortrait } from './PlayerPortrait';
import { SoldCelebration } from './SoldCelebration';
import { AuctionInventory } from './AuctionInventory';
import { RoomSettingsDialog } from './RoomSettingsDialog';
import { RoomParticipants } from './RoomParticipants';
import type { UserSettings } from '@shared/types';

interface LiveAuctionProps {
  auctionState: AuctionState;
  userFranchise: FranchiseCode;
  playerMap: ReadonlyMap<string, Player>;
  isMultiplayer: boolean;
  multiplayerRoom?: MultiplayerRoomState | null;
  clientId?: string;
  mpError?: string | null;
  announcerEnabled?: boolean;
  settings: UserSettings;
  onSettings: (settings: UserSettings) => void;
  onTimer: (seconds: number) => void;
  onEnd: () => void;
  onToggleAnnouncer?: () => void;
  onDeleteRoom?: () => void;
  onSendChat?: (text: string) => Promise<{ ok: boolean; error?: string } | undefined>;
  onPlaceBid: () => void;
  onPass: () => void;
  onTogglePause: () => void;
  onFastForwardLot?: () => void;
  onAdvanceLot: () => void;
  onRecallPlayer: (playerId: string) => void;
  onFinishRecalls: () => void;
  onInspectPlayer: (player: Player) => void;
  onOpenTeamSquads: (franchise?: FranchiseCode) => void;
  onProceedToSquads: () => void;
  // Multiplayer lobby handlers
  onSetMpFranchises?: (codes: FranchiseCode[]) => void;
  onSelectMpFranchise?: (franchise: FranchiseCode) => void;
  onToggleMpReady?: () => void;
  onUpdateMpConfig?: (updates: { mode?: AuctionMode; timerSeconds?: number; botDifficulty?: BotDifficulty }) => void;
  onFillMpAI?: () => void;
  onStartMpAuction?: () => void;
  onReplaceDisconnectedAI?: (franchise: FranchiseCode) => void;
  onKickParticipant?: (id: string) => void;
  onRemoveBot?: (code: FranchiseCode) => void;
}

export const LiveAuction: React.FC<LiveAuctionProps> = ({
  auctionState,
  userFranchise,
  playerMap,
  isMultiplayer,
  multiplayerRoom,
  clientId,
  mpError, onSendChat, onDeleteRoom,
  onPlaceBid,
  onPass,
  onTogglePause,
  settings, onSettings, onTimer, onEnd,
  onAdvanceLot,
  onRecallPlayer,
  onFinishRecalls,
  onInspectPlayer,
  onOpenTeamSquads,
  onProceedToSquads,
  onSetMpFranchises,
  onSelectMpFranchise,
  onToggleMpReady,
  onUpdateMpConfig,
  onFillMpAI,
  onStartMpAuction,
  onReplaceDisconnectedAI,
  onKickParticipant, onRemoveBot,
}) => {
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [clubsCollapsed, setClubsCollapsed] = useState(false);
  const [activityCollapsed, setActivityCollapsed] = useState(false);
  const [expandedClubs, setExpandedClubs] = useState<Set<FranchiseCode>>(() => new Set());
  const toggleClub = (code: FranchiseCode) => setExpandedClubs(previous => {
    const next = new Set(previous);
    if (next.has(code)) next.delete(code); else next.add(code);
    return next;
  });
  const [recallFilter, setRecallFilter] = useState('');  const [feedTab, setFeedTab] = useState<'activity' | 'chat'>('activity');  const [chatDraft, setChatDraft] = useState('');  const [chatError, setChatError] = useState('');

  const rules = AUCTION_MODE_RULES[auctionState.config.mode];
  const isHost = !isMultiplayer || multiplayerRoom?.hostClientId === clientId;

  const myParticipant =
    isMultiplayer && clientId && multiplayerRoom
      ? multiplayerRoom.participants[clientId]
      : null;
  const activeUserFranchise: FranchiseCode =
    isMultiplayer && myParticipant?.franchise ? myParticipant.franchise : userFranchise;

  if (isMultiplayer && multiplayerRoom && !myParticipant?.franchise && auctionState.phase !== 'lobby') {
    return <section className="seat-picker">
      <p className="home-eyebrow">Auction in progress</p><h1>Choose an available franchise</h1>
      <p>Take over a bot or vacant seat. The franchise keeps its purse, squad and existing bids.</p>
      <div className="seat-grid">{FRANCHISES.map(f => {
        const team = auctionState.teams[f.code];
        return <button key={f.code} type="button" disabled={!team.isAI || Boolean(team.isExcluded)} onClick={() => onSelectMpFranchise?.(f.code)}>
          <TeamBadge franchise={f.code} size="sm" /><strong>{f.name}</strong>
          <small>{team.isAI ? (team.isVacant ? 'Available' : 'Replace bot') : 'Taken'}</small>
        </button>;
      })}</div>
      {mpError && <p role="alert">{mpError}</p>}
    </section>;
  }

  // ================= MULTIPLAYER LOBBY =================
  if (auctionState.phase === 'lobby' && isMultiplayer && multiplayerRoom) {
    const inviteUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/?room=${multiplayerRoom.roomCode}`
        : multiplayerRoom.roomCode;

    return (
      <div className="mx-auto max-w-6xl px-4 py-6">
        <div className="broadcast-card rounded-2xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-5">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-sky-400">
                Multiplayer Auction Lobby
              </div>
              <h1 className="mt-1 flex items-center gap-3 text-3xl font-extrabold text-white">
                Room{' '}
                <span className="rounded-xl bg-amber-500/20 px-3 py-0.5 font-mono-num text-amber-300 border border-amber-400/40">
                  {multiplayerRoom.roomCode}
                </span>
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isHost && onDeleteRoom && <button type="button" onClick={onDeleteRoom}
                className="rounded-lg border border-rose-500/50 px-3 py-2 text-xs font-bold text-rose-300">Close room</button>}
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(inviteUrl);
                  setCopiedInvite(true);
                  setTimeout(() => setCopiedInvite(false), 2000);
                }}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
              >
                {copiedInvite ? (
                  <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                ) : (
                  <Copy className="h-4 w-4" aria-hidden="true" />
                )}
                {copiedInvite ? 'Invite Link Copied!' : 'Copy Invite Link'}
              </button>
              <button
                type="button"
                onClick={onToggleMpReady}
                className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                  myParticipant?.isReady
                    ? 'bg-emerald-500 text-slate-950'
                    : 'border border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                }`}
              >
                {myParticipant?.isReady ? 'Ready ✓' : 'Mark Ready'}
              </button>
            </div>
          </div>

          {mpError && (
            <div className="mt-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
              {mpError}
            </div>
          )}

          <div className="mt-6 grid gap-6 lg:grid-cols-[1.3fr_1fr]">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">
                Auction franchises
              </h2>
              <p className="lineup-hint">{isHost ? 'Select the teams to include. Managers are assigned randomly when the auction starts.' : 'The host selects teams. Managers are assigned randomly at the start.'}</p>
              <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                {FRANCHISES.map(f => {
                  const included = !auctionState.teams[f.code].isExcluded;
                  return <button key={f.code} type="button" disabled={!isHost} aria-pressed={included}
                    onClick={() => {
                      const codes = FRANCHISES.filter(x => x.code === f.code ? !included : !auctionState.teams[x.code].isExcluded).map(x => x.code);
                      if (codes.length) onSetMpFranchises?.(codes);
                    }}
                    className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 text-center ${included ? 'border-amber-400 bg-amber-500/15' : 'border-slate-700 bg-slate-900/50 opacity-55'}`}>
                    <TeamBadge franchise={f.code} size="sm" /><strong className="text-xs text-white">{f.code}</strong>
                    <small className="text-slate-400">{included ? 'Included' : 'Excluded'}</small>
                  </button>;
                })}
              </div>

              <div className="mt-5">
                <RoomParticipants room={multiplayerRoom} clientId={clientId} onKick={onKickParticipant} onRemoveBot={onRemoveBot} />
              </div>
            </div>

            <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
              <h2 className="text-sm font-bold uppercase tracking-wider text-amber-300">
                Host Controls &amp; Room Settings
              </h2>
              <div className="mt-4 space-y-4 text-xs">
                <div>
                  <span className="text-slate-400">Auction Mode</span>
                  <div className="mt-1.5 grid grid-cols-3 gap-2">
                    {(['mega', 'sprint5', 'legends'] as AuctionMode[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        disabled={!isHost}
                        onClick={() => onUpdateMpConfig?.({ mode: m })}
                        className={`rounded-lg border px-2 py-2 font-semibold transition ${
                          multiplayerRoom.config.mode === m
                            ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                            : 'border-slate-700 bg-slate-800/70 text-slate-300 disabled:opacity-50'
                        }`}
                      >
                        {AUCTION_MODE_RULES[m].label.split(' ')[0]}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="text-slate-400">Bot difficulty · Host only</span>
                  {isHost ? <>
                    <div className="mt-1.5 grid grid-cols-2 gap-2" role="group" aria-label="Bot difficulty">
                      {BOT_DIFFICULTIES.map(difficulty => <button key={difficulty} type="button"
                        aria-pressed={(multiplayerRoom.config.botDifficulty ?? 'medium') === difficulty}
                        onClick={() => onUpdateMpConfig?.({ botDifficulty: difficulty })}
                        className={`rounded-lg border px-2 py-2 font-semibold capitalize ${(multiplayerRoom.config.botDifficulty ?? 'medium') === difficulty
                          ? 'border-amber-400 bg-amber-500/20 text-amber-200' : 'border-slate-700 bg-slate-800/70 text-slate-300'}`}>
                        {difficulty}
                      </button>)}
                    </div>
                    <p className="mt-2 text-slate-400">{BOT_DIFFICULTY_DESCRIPTIONS[multiplayerRoom.config.botDifficulty ?? 'medium']}</p>
                  </> : <p className="mt-2 font-semibold capitalize text-amber-300">{multiplayerRoom.config.botDifficulty ?? 'medium'}</p>}
                </div>

                <div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Countdown Timer</span>
                    <span className="font-mono-num font-bold text-sky-300">
                      {multiplayerRoom.config.timerSeconds}s
                    </span>
                  </div>
                  <BidTimerSelect disabled={!isHost} value={multiplayerRoom.config.timerSeconds}
                    onChange={seconds => onUpdateMpConfig?.({ timerSeconds: seconds })} />
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-slate-300">
                  {rules.tagline}
                </div>

                {isHost ? (
                  <div className="space-y-2.5 pt-2">
                    <button
                      type="button"
                      onClick={onFillMpAI}
                      className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 py-2.5 font-semibold text-slate-200 hover:bg-slate-700"
                    >
                      <Users className="h-4 w-4" aria-hidden="true" />
                      Fill Empty Seats with AI Managers
                    </button>
                    <button
                      type="button"
                      onClick={onStartMpAuction}
                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 py-3 font-bold text-slate-950 shadow-lg shadow-amber-500/20 hover:brightness-105"
                    >
                      <Gavel className="h-4 w-4" aria-hidden="true" />
                      Start Live Auction
                    </button>
                  </div>
                ) : (
                  <p className="text-center text-slate-400">
                    Waiting for host to start the auction...
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ================= COMPLETED VIEW =================
  if (auctionState.phase === 'completed') {
    const myTeam = auctionState.teams[activeUserFranchise];
    return (
      <div className="mx-auto max-w-5xl px-4 py-8">
        <div className="broadcast-card rounded-2xl p-6 sm:p-8 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-300">
            <Gavel className="h-8 w-8" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-3xl font-extrabold text-white">
            AUCTION COMPLETE!
          </h1>
          <p className="mt-2 text-sm text-slate-300">
            All 10 franchises have completed their {rules.label} squads.{' '}
            {FRANCHISE_MAP[activeUserFranchise].name} signed {myTeam.roster.length} players with{' '}
            <span className="font-mono-num font-bold text-amber-300">
              {formatCurrencyLakhs(myTeam.purseLakhs)}
            </span>{' '}
            remaining.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => onOpenTeamSquads(activeUserFranchise)}
              className="rounded-xl border border-slate-700 bg-slate-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"
            >
              Inspect All 10 Squads
            </button>
            <button
              type="button"
              onClick={onProceedToSquads}
              className="rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 px-6 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/20 hover:brightness-105"
            >
              Manage Playing XI &amp; Start Tournament →
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ================= UNSOLD RECALL PHASE =================
  if (auctionState.phase === 'recall_selection') {
    const myTeam = auctionState.teams[activeUserFranchise];
    const recallsLeft = rules.maxRecallsPerTeam - myTeam.recallsUsed;
    const unsoldPlayers = auctionState.unsoldIds
      .map((id) => playerMap.get(id))
      .filter((p): p is Player => Boolean(p))
      .filter(
        (p) =>
          !recallFilter.trim() ||
          p.name.toLowerCase().includes(recallFilter.toLowerCase()) ||
          p.role.toLowerCase().includes(recallFilter.toLowerCase())
      );

    return (
      <div className="mx-auto max-w-6xl px-4 py-6">
        <div className="broadcast-card rounded-2xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                Nomination round
              </span>
              <h1 className="text-2xl font-extrabold text-white">
                Unsold Player Recalls ({unsoldPlayers.length} available)
              </h1>
              <p className="text-xs text-slate-300">
                Nominate up to {rules.maxRecallsPerTeam} unsold players for another live bid. Every club can bid. {activeUserFranchise} has{' '}
                <strong className="text-amber-300">{recallsLeft}</strong> recall(s) left.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onOpenTeamSquads(activeUserFranchise)}
                className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
              >
                View Squads
              </button>
              {isHost && (
                <button
                  type="button"
                  onClick={onFinishRecalls}
                  className="rounded-xl bg-amber-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
                >
                  Finish Recalls &amp; Finalize Squads →
                </button>
              )}
            </div>
          </div>

          <div className="mt-4">
            <input
              type="search"
              value={recallFilter}
              onChange={(e) => setRecallFilter(e.target.value)}
              placeholder="Search unsold players by name or role..."
              aria-label="Filter unsold players"
              className="w-full max-w-md rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs text-white placeholder:text-slate-500"
            />
          </div>

          <div className="mt-4 grid max-h-[60vh] gap-3 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
            {unsoldPlayers.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 p-3"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <PlayerPortrait player={p} />
                  <div className="min-w-0">
                  <div className="truncate text-sm font-bold text-white">{p.name}</div>
                  <div className="text-[11px] text-slate-400">
                    {p.role} • {p.country} • OVR {p.derivedRatings.overall} • Base{' '}
                    {formatCurrencyLakhs(p.basePriceLakhs)}
                  </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={recallsLeft <= 0 || myTeam.roster.length >= rules.maxSquad}
                  onClick={() => onRecallPlayer(p.id)}
                  className="ml-2 shrink-0 rounded-lg bg-sky-500/20 px-3 py-1.5 text-xs font-bold text-sky-300 border border-sky-400/30 hover:bg-sky-500/30 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <RotateCcw className="inline h-3 w-3 mr-1" aria-hidden="true" />
                  Nominate
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ================= LIVE BIDDING 3-COLUMN STAGE =================
  const activePlayer = auctionState.currentPlayerId
    ? playerMap.get(auctionState.currentPlayerId) ?? null
    : null;
  const myTeam = auctionState.teams[activeUserFranchise];
  const bidCheck = activePlayer
    ? canTeamBid(auctionState, activeUserFranchise, activePlayer, playerMap)
    : { allowed: false, reason: 'No active player', nextBidLakhs: 0 };
  const nextBidLakhs = activePlayer
    ? getNextBidLakhs(
        auctionState.currentBidLakhs,
        auctionState.highestBidder,
        activePlayer.basePriceLakhs
      )
    : 0;
  const maxAllowed = getMaxAllowableBidLakhs(myTeam, auctionState.config.mode);
  const timerPercent = Math.max(
    0,
    Math.min(100, (auctionState.countdownRemaining / auctionState.config.timerSeconds) * 100)
  );
  const highestTeamInfo = auctionState.highestBidder
    ? FRANCHISE_MAP[auctionState.highestBidder]
    : null;
  const activity = [
    ...auctionState.bidHistory.map(bid => ({ kind: 'bid' as const, timestamp: bid.timestamp, bid })),
    ...(auctionState.resolutions ?? (auctionState.lastResolution ? [auctionState.lastResolution] : []))
      .map(resolution => ({ kind: 'resolution' as const, timestamp: resolution.timestamp, resolution })),
  ].sort((a, b) => b.timestamp - a.timestamp);

  return (
    <div className="arena-shell">
      {inventoryOpen && <AuctionInventory auction={auctionState} players={playerMap} onClose={() => setInventoryOpen(false)} onInspect={onInspectPlayer} />}
      {settingsOpen && <RoomSettingsDialog auction={auctionState} room={multiplayerRoom} isHost={isHost} settings={settings}
        clientId={clientId} onKick={onKickParticipant} onRemoveBot={onRemoveBot}
        onSettings={onSettings} onTimer={onTimer} onEnd={onEnd} onClose={() => setSettingsOpen(false)} />}
      {/* Top Broadcast Bar */}
      {auctionState.phase === 'sold_reveal' && auctionState.lastResolution && (
        <SoldCelebration key={auctionState.lastResolution.timestamp}
          resolution={auctionState.lastResolution}
          player={playerMap.get(auctionState.lastResolution.playerId)} />
      )}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/90 px-4 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span aria-label="VITBPL Auction" className="arena-brand">V<span>A</span></span>
          <span className="font-display text-sm font-bold uppercase text-amber-300">
            {rules.label}
          </span>
          <span className="text-slate-400">
            Lot{' '}
            <strong className="font-mono-num text-white">
              {Math.min(auctionState.currentIndex + 1, auctionState.playerOrder.length)}
            </strong>{' '}
            / {auctionState.playerOrder.length}
          </span>
          {activePlayer && (
            <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 font-semibold text-sky-300 border border-sky-400/30">
              Set: {activePlayer.auctionSet}
            </span>
          )}
          <span className="text-slate-400">
            Unsold: <strong className="font-mono-num text-slate-200">{auctionState.unsoldIds.length}</strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setInventoryOpen(true)} className="arena-tool"><List size={16} /> Inventory</button>
          <button type="button" onClick={() => setSettingsOpen(true)} className="arena-tool"><Settings size={16} /> Settings</button>
          {isMultiplayer && isHost && onDeleteRoom && <button type="button" onClick={onDeleteRoom}
            className="rounded-lg border border-rose-500/50 px-2.5 py-1.5 text-xs font-bold text-rose-300">Close room</button>}
          {isHost && (
            <button
              type="button"
              onClick={onTogglePause}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 font-semibold text-slate-200 hover:bg-slate-700"
            >
              {auctionState.isPaused ? (
                <>
                  <Play className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  Resume
                </>
              ) : (
                <>
                  <Pause className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                  Pause
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {mpError && (
        <div className="mb-3 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2 text-xs text-rose-300">
          {mpError}
        </div>
      )}

      {/* 3-Column Desktop Broadcast Layout */}
      <div className={`arena-layout ${clubsCollapsed ? 'clubs-collapsed' : ''} ${activityCollapsed ? 'activity-collapsed' : ''}`}>
        <button type="button" className="arena-edge-toggle arena-edge-clubs"
          aria-label={clubsCollapsed ? 'Expand clubs' : 'Collapse clubs'} aria-expanded={!clubsCollapsed}
          aria-controls="arena-clubs-panel" title={clubsCollapsed ? 'Expand clubs' : 'Collapse clubs'}
          onClick={() => setClubsCollapsed(value => !value)}>
          {clubsCollapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
        </button>
        <button type="button" className="arena-edge-toggle arena-edge-activity"
          aria-label={activityCollapsed ? 'Expand activity' : 'Collapse activity'} aria-expanded={!activityCollapsed}
          aria-controls="arena-activity-panel" title={activityCollapsed ? 'Expand activity' : 'Collapse activity'}
          onClick={() => setActivityCollapsed(value => !value)}>
          {activityCollapsed ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}
        </button>
        {/* LEFT PANEL: Teams & Purses */}
        <aside
          id="arena-clubs-panel"
          aria-label="Clubs (10) and Squad Counts"
          className="arena-clubs"
        >
          <div className="arena-panel-heading">
            <button type="button" className="arena-panel-toggle arena-mobile-toggle" aria-label={clubsCollapsed ? 'Expand clubs' : 'Collapse clubs'}
              aria-expanded={!clubsCollapsed} onClick={() => setClubsCollapsed(value => !value)}>
              {clubsCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />} <span>Clubs</span>
            </button>
            <span className="arena-panel-title">Clubs</span>
            {!clubsCollapsed && <span className="text-[11px] text-slate-400">Max {rules.maxSquad} / {rules.maxOverseasSquad} OS</span>}
          </div>
          {!clubsCollapsed && <div className="arena-club-list grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
            {FRANCHISES.filter(f => !auctionState.teams[f.code].isExcluded).map((f) => {
              const t = auctionState.teams[f.code];
              const os = getOverseasCount(t, playerMap);
              const isLeader = auctionState.highestBidder === f.code;
              const isUser = f.code === activeUserFranchise;
              const mpHolder =
                isMultiplayer && multiplayerRoom
                  ? Object.values(multiplayerRoom.participants).find(
                      (p) => p.franchise === f.code
                    )
                  : null;

              return (
                <div
                  key={f.code}
                  className={`arena-club-row rounded-xl border px-2.5 py-2 transition ${
                    isLeader
                      ? 'border-amber-400 bg-amber-500/15 shadow-md shadow-amber-500/10'
                      : isUser
                      ? 'border-sky-400/50 bg-sky-500/10'
                      : 'border-slate-800/90 bg-slate-900/60'
                  }`}
                >
                  <div className="arena-club-summary"><button
                    type="button"
                    onClick={() => toggleClub(f.code)}
                    aria-expanded={expandedClubs.has(f.code)}
                    className="flex min-w-0 items-center gap-2 text-left"
                  >
                    <TeamBadge franchise={f.code} size="sm" variant="crest" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 text-xs font-bold text-white">
                        <span>{f.shortName}</span>
                        {isUser && (
                          <span className="rounded bg-sky-500/25 px-1 text-[9px] text-sky-300">
                            YOU
                          </span>
                        )}
                        {t.passedCurrentPlayer && (
                          <span className="rounded bg-slate-700 px-1 text-[9px] text-slate-400">
                            PASS
                          </span>
                        )}
                      </div>
                      <div className="truncate text-[10px] text-slate-400">
                        {t.roster.length}/{rules.maxSquad} ({os} OS)
                      </div>
                    </div>
                  </button>

                  <div className="text-right">
                    <button type="button" className="arena-purse-toggle" aria-label={`${expandedClubs.has(f.code) ? 'Collapse' : 'Expand'} ${f.name} squad`}
                      aria-expanded={expandedClubs.has(f.code)} onClick={() => toggleClub(f.code)}><span className="font-mono-num text-xs font-bold text-amber-300">
                      {formatCurrencyLakhs(t.purseLakhs)}
                    </span><ChevronDown size={15} className={expandedClubs.has(f.code) ? 'chevron-open' : ''} /></button>
                    {mpHolder && !mpHolder.connected && isHost && onReplaceDisconnectedAI && (
                      <button
                        type="button"
                        onClick={() => onReplaceDisconnectedAI(f.code)}
                        className="mt-0.5 inline-flex items-center gap-0.5 text-[10px] text-rose-300 hover:underline"
                        title="Replace disconnected manager with AI"
                      >
                        <WifiOff className="h-2.5 w-2.5" aria-hidden="true" /> Sub AI
                      </button>
                    )}
                  </div>
                  </div>
                  {expandedClubs.has(f.code) && <div className="arena-club-roster">
                    {isMultiplayer && isHost && onSetMpFranchises && <button type="button" className="text-xs text-rose-300"
                      onClick={() => { const codes = FRANCHISES.filter(x => x.code !== f.code && !auctionState.teams[x.code].isExcluded).map(x => x.code);
                        if (codes.length && window.confirm('Remove ' + f.name + ' from this auction?')) onSetMpFranchises(codes); }}>Remove team</button>}
                    {t.roster.length === 0 ? <p>No players purchased yet.</p> : t.roster.map(entry => {
                      const player = playerMap.get(entry.playerId);
                      return <div key={entry.playerId} className="arena-roster-player">
                        <button type="button" onClick={() => player && onInspectPlayer(player)} disabled={!player}>
                          <strong>{player?.name ?? entry.playerId}</strong><small>{player?.referenceRole ?? player?.role ?? 'Player'}</small>
                        </button><span>{formatCurrencyLakhs(entry.purchasePriceLakhs)}</span>
                      </div>;
                    })}
                  </div>}
                </div>
              );
            })}
          </div>}
        </aside>

        {/* CENTER PANEL: Active Player Stage & Bid Controls */}
        <section
          aria-label="Active Auction Stage"
          className="arena-stage"
          style={
            highestTeamInfo
              ? {
                  borderColor: `${highestTeamInfo.primaryColor}99`,
                  background: `radial-gradient(circle at 50% 0%, ${highestTeamInfo.primaryColor}25, transparent 58%), linear-gradient(155deg, rgba(22,32,54,0.96), rgba(10,16,30,0.98))`,
                }
              : undefined
          }
        >
          {/* SOLD / UNSOLD Animated Overlay */}
          {(auctionState.phase === 'sold_reveal' || auctionState.phase === 'unsold_reveal') &&
            auctionState.lastResolution && (
              <div className="animate-gavel mb-5 flex flex-col items-center justify-center rounded-2xl border-2 border-amber-400/60 bg-slate-950/95 p-6 text-center shadow-2xl">
                {auctionState.lastResolution.status === 'sold' &&
                auctionState.lastResolution.winningTeam ? (
                  <>
                    <span className="rounded-full bg-emerald-500/20 px-4 py-1 font-display text-sm font-bold uppercase tracking-widest text-emerald-300 border border-emerald-400/40">
                      SOLD! HAMMER DOWN
                    </span>
                    <div className="mt-3 flex items-center gap-3">
                      <TeamBadge
                        franchise={auctionState.lastResolution.winningTeam}
                        size="lg"
                      />
                      <div className="text-left">
                        <div className="font-display text-2xl font-extrabold text-white">
                          {auctionState.lastResolution.playerName}
                        </div>
                        <div className="text-sm text-amber-300">
                          Acquired by{' '}
                          <strong>
                            {FRANCHISE_MAP[auctionState.lastResolution.winningTeam].name}
                          </strong>{' '}
                          for{' '}
                          <strong className="font-mono-num">
                            {formatCurrencyLakhs(auctionState.lastResolution.priceLakhs)}
                          </strong>
                        </div>
                      </div>
                    </div>
                  </>
                ) : (
                  <>
                    <span className="rounded-full bg-rose-500/20 px-4 py-1 font-display text-sm font-bold uppercase tracking-widest text-rose-300 border border-rose-400/40">
                      UNSOLD
                    </span>
                    <div className="mt-2 font-display text-2xl font-bold text-white">
                      {auctionState.lastResolution.playerName}
                    </div>
                    <p className="mt-1 text-xs text-slate-400">
                      Added to the Accelerated Unsold Recall Pool
                    </p>
                  </>
                )}

                {isHost && (
                  <button
                    type="button"
                    onClick={onAdvanceLot}
                    className="mt-4 rounded-xl bg-amber-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
                  >
                    Next Player →
                  </button>
                )}
              </div>
            )}

          {activePlayer ? (
            <>
              <div className="arena-player-card">
              <div className="arena-player-header">
                <PlayerPortrait player={activePlayer} />
                <div className="min-w-0">
                  <div className="arena-player-title">
                    <h1 className="arena-player-name">{activePlayer.name}</h1>
                    <span className="arena-ovr" aria-label={`Overall rating ${activePlayer.derivedRatings.overall}`}>
                      <strong>{activePlayer.derivedRatings.overall}</strong><small>OVR</small>
                    </span>
                  </div>
                  <p className="mt-2 text-lg text-slate-300">{activePlayer.role} · {activePlayer.country}</p>
                  <p className="mt-3 text-sm text-slate-400">
                    Base <strong className="text-orange-400">{formatCurrencyLakhs(activePlayer.basePriceLakhs)}</strong>
                    <span className="ml-4">Set <strong className="text-white">{activePlayer.auctionSet}</strong></span>
                  </p>
                </div>
              </div>
              {(() => {
                const { title, scope, tiles } = getPrimaryStats(activePlayer);
                return <div className="arena-section">
                  <div className="arena-section-title">{title} <span>{scope}</span></div>
                  <div className="arena-stat-grid">{tiles.map(([label, value]) =>
                    <div className="arena-stat" key={label}><strong>{value ?? '—'}</strong><small>{label}</small></div>
                  )}</div>
                </div>;
              })()}
              <div className="arena-section">
                <div className="arena-section-title">{activePlayer.domesticT20Stats ? 'SMAT since 2023' : activePlayer.internationalT20Stats ? 'T20I since 2023' : 'In the IPL since 2023'}</div>
                {(activePlayer.domesticT20Stats ?? activePlayer.internationalT20Stats ?? activePlayer.historicalStats).recentWindow2023Plus ? (
                  <p className="text-sm text-slate-300">
                    {(activePlayer.domesticT20Stats ?? activePlayer.internationalT20Stats ?? activePlayer.historicalStats).recentWindow2023Plus?.runs} runs · {(activePlayer.domesticT20Stats ?? activePlayer.internationalT20Stats ?? activePlayer.historicalStats).recentWindow2023Plus?.wickets} wickets
                    {' · '}SR {(activePlayer.domesticT20Stats ?? activePlayer.internationalT20Stats ?? activePlayer.historicalStats).recentWindow2023Plus?.strikeRate?.toFixed(1) ?? '—'}
                    {' · '}Economy {(activePlayer.domesticT20Stats ?? activePlayer.internationalT20Stats ?? activePlayer.historicalStats).recentWindow2023Plus?.economy?.toFixed(2) ?? '—'}
                  </p>
                ) : <p className="text-sm text-slate-400">Verified recent statistics unavailable.</p>}
              </div>
              <div className="arena-section">
                <div className="arena-section-title">Specialities</div>
                <div className="flex flex-wrap gap-2">
                  {(activePlayer.derivedRatings.specialties?.length ? activePlayer.derivedRatings.specialties : [activePlayer.role]).map(tag =>
                    <span className="arena-tag" key={tag}>{tag}</span>
                  )}
                </div>
              </div>
              </div>
              <div className="arena-bid-deck">
                <div>
                  <div className="arena-label">Current bid</div>
                  <strong className="arena-bid-price">{auctionState.currentBidLakhs > 0 ? formatCurrencyLakhs(auctionState.currentBidLakhs) : '—'}</strong>
                </div>
                <div className="flex items-center gap-3">
                  {auctionState.highestBidder ? <>
                    <TeamBadge franchise={auctionState.highestBidder} size="md" />
                    <div><strong className="text-white">Leads</strong><p className="text-sm text-slate-400">{FRANCHISE_MAP[auctionState.highestBidder].shortName}</p></div>
                  </> : <span className="text-sm text-slate-400">Awaiting opening bid</span>}
                </div>
                <div className="arena-clock" style={{background: `conic-gradient(#55e0c0 ${timerPercent}%, #29414a 0)`}}>
                  <span>{auctionState.countdownRemaining}s</span>
                </div>
              </div>
              <div className="arena-next">
                <div><div className="arena-label">Next bid</div><strong>{formatCurrencyLakhs(nextBidLakhs)}</strong></div>
                <div><div className="arena-label">Your franchise · {activeUserFranchise}</div>
                  <p className="text-sm text-slate-300">Purse {formatCurrencyLakhs(myTeam.purseLakhs)} · Squad {myTeam.roster.length}/{rules.maxSquad} · Overseas {getOverseasCount(myTeam, playerMap)}/{rules.maxOverseasSquad}</p>
                </div>
              </div>

              {/* Action Controls */}
              <div className="arena-actions">
                <button
                  type="button"
                  disabled={!bidCheck.allowed}
                  onClick={onPlaceBid}
                  className="arena-bid-button"
                >
                  {auctionState.highestBidder === activeUserFranchise
                    ? `LEADING (${formatCurrencyLakhs(auctionState.currentBidLakhs)})`
                    : <><Gavel size={18} aria-hidden="true" /> Place bid: {formatCurrencyLakhs(nextBidLakhs)}</>}
                </button>

                <button
                  type="button"
                  disabled={
                    auctionState.phase !== 'bidding' ||
                    myTeam.passedCurrentPlayer ||
                    auctionState.highestBidder === activeUserFranchise
                  }
                  onClick={onPass}
                  className="rounded-xl border border-slate-700 bg-slate-800 px-5 py-3.5 text-sm font-bold text-slate-200 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  Pass
                </button>

                <button
                  type="button"
                  onClick={() => onInspectPlayer(activePlayer)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3.5 text-sm font-semibold text-sky-300 hover:bg-slate-800"
                >
                  <Eye className="h-4 w-4" aria-hidden="true" />
                  Player Details
                </button>
              </div>

              {/* Budget Guard Helper */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                <span>
                  Your Purse:{' '}
                  <strong className="font-mono-num text-amber-300">
                    {formatCurrencyLakhs(myTeam.purseLakhs)}
                  </strong>{' '}
                  • Max Legal Bid (after min squad reserve):{' '}
                  <strong className="font-mono-num text-sky-300">
                    {formatCurrencyLakhs(maxAllowed)}
                  </strong>
                </span>
                {!bidCheck.allowed && bidCheck.reason && (
                  <span className="text-amber-400">{bidCheck.reason}</span>
                )}
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-slate-400">
              Preparing next auction lot...
            </div>
          )}
        </section>

        {/* RIGHT PANEL: Live Bid History */}
        <aside
          id="arena-activity-panel"
          aria-label="Live Bid History"
          className="arena-activity"
        >
          <div className="arena-panel-heading"><button type="button" className="arena-panel-toggle arena-mobile-toggle"
            aria-label={activityCollapsed ? 'Expand activity' : 'Collapse activity'} aria-expanded={!activityCollapsed}
            onClick={() => setActivityCollapsed(value => !value)}>
            {activityCollapsed ? <ChevronLeft size={16} /> : <ChevronRight size={16} />} <span>Activity</span>
          </button><span className="arena-panel-title">Activity</span></div>
          {!activityCollapsed && <>
          <div className="arena-feed-tabs">
            <button type="button" aria-pressed={feedTab === 'activity'} onClick={() => setFeedTab('activity')}>Activity</button>
            {isMultiplayer && <button type="button" aria-pressed={feedTab === 'chat'} onClick={() => setFeedTab('chat')}>Chat</button>}
          </div>
          {feedTab === 'activity' ? <>
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Activity
            </h2>
            <span className="text-[11px] text-slate-400">
              {activity.length} events
            </span>
          </div>
          <div className="max-h-[460px] space-y-2 overflow-y-auto pr-1">
            {activity.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                No bids placed yet. Waiting for opening paddle.
              </p>
            ) : (
              activity.map(event => event.kind === 'resolution' ? (
                <div key={`result_${event.timestamp}_${event.resolution.playerId}`} className="rounded-xl border border-slate-700 bg-slate-900/70 px-3 py-2 text-xs">
                  <strong className={event.resolution.status === 'sold' ? 'text-emerald-300' : 'text-slate-400'}>
                    {event.resolution.status === 'sold' ? 'Sold' : 'Unsold'}
                  </strong>
                  <span className="ml-2 text-white">{event.resolution.playerName}</span>
                  {event.resolution.winningTeam && <p className="mt-1 text-slate-400">
                    {event.resolution.winningTeam} · {formatCurrencyLakhs(event.resolution.priceLakhs)}
                  </p>}
                </div>
              ) : (
                <div
                  key={event.bid.id}
                  className="flex items-center justify-between rounded-xl border border-slate-800/90 bg-slate-900/70 px-3 py-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <TeamBadge franchise={event.bid.franchise} size="sm" variant="crest" />
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-white">
                        {event.bid.playerName}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {event.bid.franchise} {event.bid.isAI ? '• AI' : '• Manager'}
                      </div>
                    </div>
                  </div>
                  <div className="ml-2 shrink-0 font-mono-num font-bold text-amber-300">
                    {formatCurrencyLakhs(event.bid.amountLakhs)}
                  </div>
                </div>
              ))
            )}
          </div>
          </> : <div className="arena-chat">
            <div className="arena-chat-messages">
              {(multiplayerRoom?.chatMessages ?? []).map(message => (
                <p key={message.id}><strong>{message.managerName}</strong> {message.text}</p>
              ))}
            </div>
            <form onSubmit={async event => {
              event.preventDefault();
              if (!chatDraft.trim() || !onSendChat) return;
              const result = await onSendChat(chatDraft.trim());
              if (result?.ok) { setChatDraft(''); setChatError(''); }
              else setChatError(result?.error ?? 'Message could not be sent.');
            }}>
              <input aria-label="Chat message" placeholder="Type a message..." maxLength={300} value={chatDraft} onChange={event => setChatDraft(event.target.value)} />
              <button type="submit" disabled={!chatDraft.trim()}>Send</button>
            </form>
            {chatError && <p role="alert">{chatError}</p>}
          </div>}
          </>}
        </aside>
      </div>
    </div>
  );
};
