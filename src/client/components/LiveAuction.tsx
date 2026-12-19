import React, { useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  FastForward,
  Gavel,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Users,
  WifiOff,
  Zap,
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
  AuctionState,
  FranchiseCode,
  MultiplayerRoomState,
  Player,
} from '@shared/types';
import { TeamBadge } from './TeamBadge';

interface LiveAuctionProps {
  auctionState: AuctionState;
  userFranchise: FranchiseCode;
  playerMap: ReadonlyMap<string, Player>;
  isMultiplayer: boolean;
  multiplayerRoom?: MultiplayerRoomState | null;
  clientId?: string;
  mpError?: string | null;
  onPlaceBid: () => void;
  onPass: () => void;
  onTogglePause: () => void;
  onFastForwardLot?: () => void;
  onSkipToComplete?: () => void;
  onAdvanceLot: () => void;
  onRecallPlayer: (playerId: string) => void;
  onFinishRecalls: () => void;
  onInspectPlayer: (player: Player) => void;
  onOpenTeamSquads: (franchise?: FranchiseCode) => void;
  onProceedToSquads: () => void;
  // Multiplayer lobby handlers
  onSelectMpFranchise?: (franchise: FranchiseCode) => void;
  onToggleMpReady?: () => void;
  onUpdateMpConfig?: (updates: { mode?: AuctionMode; timerSeconds?: number }) => void;
  onFillMpAI?: () => void;
  onStartMpAuction?: () => void;
  onReplaceDisconnectedAI?: (franchise: FranchiseCode) => void;
}

export const LiveAuction: React.FC<LiveAuctionProps> = ({
  auctionState,
  userFranchise,
  playerMap,
  isMultiplayer,
  multiplayerRoom,
  clientId,
  mpError,
  onPlaceBid,
  onPass,
  onTogglePause,
  onFastForwardLot,
  onSkipToComplete,
  onAdvanceLot,
  onRecallPlayer,
  onFinishRecalls,
  onInspectPlayer,
  onOpenTeamSquads,
  onProceedToSquads,
  onSelectMpFranchise,
  onToggleMpReady,
  onUpdateMpConfig,
  onFillMpAI,
  onStartMpAuction,
  onReplaceDisconnectedAI,
}) => {
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [recallFilter, setRecallFilter] = useState('');

  const rules = AUCTION_MODE_RULES[auctionState.config.mode];
  const isHost = !isMultiplayer || multiplayerRoom?.hostClientId === clientId;

  const myParticipant =
    isMultiplayer && clientId && multiplayerRoom
      ? multiplayerRoom.participants[clientId]
      : null;
  const activeUserFranchise: FranchiseCode =
    isMultiplayer && myParticipant?.franchise ? myParticipant.franchise : userFranchise;

  // ================= MULTIPLAYER LOBBY =================
  if (auctionState.phase === 'lobby' && isMultiplayer && multiplayerRoom) {
    const participants = Object.values(multiplayerRoom.participants);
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
                Select Your Franchise Seat
              </h2>
              <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                {FRANCHISES.map((f) => {
                  const holder = participants.find((p) => p.franchise === f.code);
                  const isMine = holder?.clientId === clientId;
                  const takenByOther = Boolean(holder && !isMine);
                  return (
                    <button
                      key={f.code}
                      type="button"
                      disabled={takenByOther}
                      onClick={() => onSelectMpFranchise?.(f.code)}
                      className={`flex flex-col items-center gap-1.5 rounded-xl border p-3 text-center transition ${
                        isMine
                          ? 'border-amber-400 bg-amber-500/15'
                          : takenByOther
                          ? 'cursor-not-allowed border-slate-800 bg-slate-900/40 opacity-55'
                          : 'border-slate-700/80 bg-slate-900/80 hover:border-sky-400'
                      }`}
                    >
                      <TeamBadge franchise={f.code} size="sm" />
                      <span className="text-xs font-bold text-white">{f.code}</span>
                      <span className="truncate max-w-full text-[10px] text-slate-400">
                        {holder ? holder.managerName : 'AI Seat'}
                      </span>
                    </button>
                  );
                })}
              </div>

              <h2 className="mt-6 text-sm font-bold uppercase tracking-wider text-slate-300">
                Connected Managers ({participants.length})
              </h2>
              <div className="mt-2 space-y-2">
                {participants.map((p) => (
                  <div
                    key={p.clientId}
                    className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 px-3.5 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      {p.franchise ? (
                        <TeamBadge franchise={p.franchise} size="xs" />
                      ) : (
                        <span className="h-6 w-6 rounded-lg bg-slate-800" />
                      )}
                      <span className="font-semibold text-white">{p.managerName}</span>
                      {p.isHost && (
                        <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                          HOST
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[11px] font-semibold ${
                          p.isReady ? 'text-emerald-400' : 'text-slate-400'
                        }`}
                      >
                        {p.isReady ? 'Ready' : 'Waiting'}
                      </span>
                      <span
                        className={`h-2 w-2 rounded-full ${
                          p.connected ? 'bg-emerald-400' : 'bg-rose-400'
                        }`}
                        title={p.connected ? 'Connected' : 'Disconnected'}
                      />
                    </div>
                  </div>
                ))}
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
                  <div className="flex justify-between">
                    <span className="text-slate-400">Countdown Timer</span>
                    <span className="font-mono-num font-bold text-sky-300">
                      {multiplayerRoom.config.timerSeconds}s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={3}
                    max={60}
                    disabled={!isHost}
                    value={multiplayerRoom.config.timerSeconds}
                    onChange={(e) =>
                      onUpdateMpConfig?.({ timerSeconds: Number(e.target.value) })
                    }
                    className="mt-1.5 w-full accent-amber-400 disabled:opacity-50"
                  />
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
                Accelerated Round
              </span>
              <h1 className="text-2xl font-extrabold text-white">
                Unsold Player Recalls ({unsoldPlayers.length} available)
              </h1>
              <p className="text-xs text-slate-300">
                Each franchise may recall up to 3 unsold players. {activeUserFranchise} has{' '}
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

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {unsoldPlayers.slice(0, 36).map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/70 p-3"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-bold text-white">{p.name}</div>
                  <div className="text-[11px] text-slate-400">
                    {p.role} • {p.country} • OVR {p.derivedRatings.overall} (EST) • Base{' '}
                    {formatCurrencyLakhs(p.basePriceLakhs)}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={recallsLeft <= 0 || myTeam.roster.length >= rules.maxSquad}
                  onClick={() => onRecallPlayer(p.id)}
                  className="ml-2 shrink-0 rounded-lg bg-sky-500/20 px-3 py-1.5 text-xs font-bold text-sky-300 border border-sky-400/30 hover:bg-sky-500/30 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <RotateCcw className="inline h-3 w-3 mr-1" aria-hidden="true" />
                  Recall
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

  return (
    <div className="mx-auto max-w-[1440px] px-3 py-4 sm:px-4">
      {/* Top Broadcast Bar */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/90 px-4 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-3">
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
          <button
            type="button"
            onClick={() => onOpenTeamSquads(activeUserFranchise)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 font-semibold text-slate-200 hover:bg-slate-700"
          >
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            Team Squads
          </button>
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
          {!isMultiplayer && onFastForwardLot && (
            <button
              type="button"
              onClick={onFastForwardLot}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 font-semibold text-sky-300 hover:bg-sky-500/25"
            >
              <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
              Skip / Sim Lot
            </button>
          )}
          {!isMultiplayer && onSkipToComplete && (
            <button
              type="button"
              onClick={onSkipToComplete}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 font-semibold text-amber-300 hover:bg-amber-500/25"
            >
              <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
              Fast-Forward Auction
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
      <div className="grid gap-4 lg:grid-cols-[285px_minmax(0,1fr)_300px]">
        {/* LEFT PANEL: Teams & Purses */}
        <aside
          aria-label="Franchise Purses and Squad Counts"
          className="broadcast-card order-2 rounded-2xl p-3.5 lg:order-1"
        >
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Franchise Purses
            </h2>
            <span className="text-[11px] text-slate-400">
              Max {rules.maxSquad} / {rules.maxOverseasSquad} OS
            </span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
            {FRANCHISES.map((f) => {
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
                  className={`flex items-center justify-between rounded-xl border px-2.5 py-2 transition ${
                    isLeader
                      ? 'border-amber-400 bg-amber-500/15 shadow-md shadow-amber-500/10'
                      : isUser
                      ? 'border-sky-400/50 bg-sky-500/10'
                      : 'border-slate-800/90 bg-slate-900/60'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onOpenTeamSquads(f.code)}
                    className="flex min-w-0 items-center gap-2 text-left"
                  >
                    <TeamBadge franchise={f.code} size="xs" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1 text-xs font-bold text-white">
                        <span>{f.code}</span>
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
                    <div className="font-mono-num text-xs font-bold text-amber-300">
                      {formatCurrencyLakhs(t.purseLakhs)}
                    </div>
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
              );
            })}
          </div>
        </aside>

        {/* CENTER PANEL: Active Player Stage & Bid Controls */}
        <section
          aria-label="Active Auction Stage"
          className="broadcast-card relative order-1 overflow-hidden rounded-2xl p-5 sm:p-6 lg:order-2"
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
              {/* Countdown & Player Header */}
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
                <div className="flex items-center gap-4">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-amber-400/40 bg-gradient-to-br from-amber-500/25 to-sky-500/20 font-display text-2xl font-extrabold text-amber-300 shadow-lg">
                    {activePlayer.initials}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="text-2xl font-extrabold text-white sm:text-3xl">
                        {activePlayer.name}
                      </h1>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          activePlayer.isOverseas
                            ? 'bg-sky-500/20 text-sky-300 border border-sky-400/30'
                            : 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                        }`}
                      >
                        {activePlayer.isOverseas
                          ? `Overseas • ${activePlayer.country}`
                          : 'India • Domestic'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-300 sm:text-sm">
                      {activePlayer.role} • {activePlayer.battingHand} •{' '}
                      {activePlayer.bowlingStyle === 'None'
                        ? 'Non-bowler'
                        : activePlayer.bowlingStyle}
                      {activePlayer.age ? ` • Age ${activePlayer.age}` : ''}
                    </p>
                  </div>
                </div>

                {/* Animated Countdown Timer */}
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Timer
                    </div>
                    <div
                      className={`font-mono-num text-3xl font-extrabold ${
                        auctionState.countdownRemaining <= 4
                          ? 'text-rose-400 animate-pulse'
                          : 'text-sky-300'
                      }`}
                    >
                      {auctionState.countdownRemaining}s
                    </div>
                  </div>
                  <div className="h-12 w-2 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`w-full transition-all duration-300 ${
                        auctionState.countdownRemaining <= 4 ? 'bg-rose-500' : 'bg-sky-400'
                      }`}
                      style={{ height: `${timerPercent}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Ratings & Stats Strip */}
              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3">
                  <div className="text-[10px] uppercase text-slate-400">
                    Batting {activePlayer.derivedRatings.isEstimated ? '(EST)' : ''}
                  </div>
                  <div className="mt-0.5 font-mono-num text-xl font-bold text-sky-300">
                    {activePlayer.derivedRatings.batting}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3">
                  <div className="text-[10px] uppercase text-slate-400">
                    Bowling {activePlayer.derivedRatings.isEstimated ? '(EST)' : ''}
                  </div>
                  <div className="mt-0.5 font-mono-num text-xl font-bold text-emerald-300">
                    {activePlayer.derivedRatings.bowling}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3">
                  <div className="text-[10px] uppercase text-slate-400">Recent Form</div>
                  <div className="mt-0.5 flex items-center gap-1 text-base font-bold text-amber-300">
                    <Zap className="h-4 w-4" aria-hidden="true" />
                    {activePlayer.derivedRatings.recentForm}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/75 p-3">
                  <div className="text-[10px] uppercase text-slate-400">IPL Stats</div>
                  <div className="mt-0.5 text-xs font-semibold text-slate-200">
                    {activePlayer.historicalStats.runs !== null
                      ? `${activePlayer.historicalStats.runs}R • ${
                          activePlayer.historicalStats.wickets ?? 0
                        }W`
                      : 'Starter Profile (Import Cricsheet)'}
                  </div>
                </div>
              </div>

              {/* Current Bid & Highest Bidder Box */}
              <div className="mt-5 grid gap-4 rounded-2xl border border-slate-700/80 bg-slate-950/75 p-4 sm:grid-cols-3 sm:items-center">
                <div>
                  <div className="text-[11px] uppercase tracking-wider text-slate-400">
                    Base Price
                  </div>
                  <div className="mt-0.5 font-mono-num text-xl font-bold text-slate-200">
                    {formatCurrencyLakhs(activePlayer.basePriceLakhs)}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] uppercase tracking-wider text-amber-300">
                    Current Bid
                  </div>
                  <div className="mt-0.5 font-mono-num text-3xl font-extrabold text-amber-400">
                    {auctionState.currentBidLakhs > 0
                      ? formatCurrencyLakhs(auctionState.currentBidLakhs)
                      : 'No Bids Yet'}
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {auctionState.highestBidder ? (
                    <>
                      <TeamBadge franchise={auctionState.highestBidder} size="md" />
                      <div>
                        <div className="text-[10px] uppercase text-slate-400">Highest Bidder</div>
                        <div className="font-display text-lg font-bold text-white">
                          {FRANCHISE_MAP[auctionState.highestBidder].shortName}
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="text-xs text-slate-500">
                      Opening bid starts at {formatCurrencyLakhs(activePlayer.basePriceLakhs)}
                    </div>
                  )}
                </div>
              </div>

              {/* Action Controls */}
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={!bidCheck.allowed}
                  onClick={onPlaceBid}
                  className="flex-1 min-w-[200px] rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 px-6 py-3.5 font-display text-xl font-extrabold text-slate-950 shadow-xl shadow-amber-500/20 transition hover:brightness-105 disabled:cursor-not-allowed disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 disabled:shadow-none"
                >
                  {auctionState.highestBidder === activeUserFranchise
                    ? `LEADING (${formatCurrencyLakhs(auctionState.currentBidLakhs)})`
                    : `PLACE BID • ${formatCurrencyLakhs(nextBidLakhs)}`}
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
          aria-label="Live Bid History"
          className="broadcast-card order-3 rounded-2xl p-3.5"
        >
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Live Bid Feed
            </h2>
            <span className="text-[11px] text-slate-400">
              {auctionState.bidHistory.length} bids
            </span>
          </div>
          <div className="max-h-[460px] space-y-2 overflow-y-auto pr-1">
            {auctionState.bidHistory.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                No bids placed yet. Waiting for opening paddle.
              </p>
            ) : (
              auctionState.bidHistory.slice(0, 35).map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between rounded-xl border border-slate-800/90 bg-slate-900/70 px-3 py-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <TeamBadge franchise={entry.franchise} size="xs" />
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-white">
                        {entry.playerName}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {entry.franchise} {entry.isAI ? '• AI' : '• Manager'}
                      </div>
                    </div>
                  </div>
                  <div className="ml-2 shrink-0 font-mono-num font-bold text-amber-300">
                    {formatCurrencyLakhs(entry.amountLakhs)}
                  </div>
                </div>
              ))
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
