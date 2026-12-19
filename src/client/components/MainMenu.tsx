import React, { useId } from 'react';
import {
  BookOpen,
  Database,
  Gavel,
  Link2,
  Play,
  RotateCcw,
  Settings,
  Shield,
  Trophy,
  Users,
} from 'lucide-react';
import { AUCTION_MODE_RULES, FRANCHISES, FRANCHISE_MAP } from '@shared/constants';
import type { FranchiseCode, SavedGameState } from '@shared/types';
import { TeamBadge } from './TeamBadge';

interface MainMenuProps {
  managerName: string;
  onManagerNameChange: (name: string) => void;
  userFranchise: FranchiseCode;
  onSelectFranchise: (code: FranchiseCode) => void;
  savedGame: SavedGameState | null;
  onCreateAuction: () => void;
  onJoinAuction: () => void;
  onPlaySolo: () => void;
  onContinueSaved: () => void;
  onResetSave: () => void;
  onOpenDatabase: () => void;
  onOpenSquads: () => void;
  onOpenTournament: () => void;
  onOpenHowToPlay: () => void;
  onOpenSettings: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  managerName,
  onManagerNameChange,
  userFranchise,
  onSelectFranchise,
  savedGame,
  onCreateAuction,
  onJoinAuction,
  onPlaySolo,
  onContinueSaved,
  onResetSave,
  onOpenDatabase,
  onOpenSquads,
  onOpenTournament,
  onOpenHowToPlay,
  onOpenSettings,
}) => {
  const managerInputId = useId();
  const activeFranchise = FRANCHISE_MAP[userFranchise];
  const hasSavedProgress = Boolean(savedGame?.auctionState || savedGame?.tournament);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:py-8">
      {/* Hero Broadcast Banner */}
      <section
        aria-label="Franchise Command Center"
        className="broadcast-card relative overflow-hidden rounded-2xl p-6 sm:p-8"
        style={{
          borderColor: `${activeFranchise.primaryColor}66`,
          background: `radial-gradient(circle at 90% 10%, ${activeFranchise.primaryColor}30, transparent 48%), linear-gradient(155deg, #111c34, #090f1e)`,
        }}
      >
        <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr] lg:items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/30 bg-amber-500/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-amber-300">
              <span>TATA IPL 2023–2025 Calibrated Engine</span>
            </div>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
              CRICPREMIER <span className="text-amber-400">AUCTION</span> &amp; LEAGUE
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Command the auction table, outsmart rival AI directors or friends in real-time
              Socket.IO rooms, build your Playing XI with Impact Player tactics, and simulate a full
              74-match season ball by ball.
            </p>

            {/* Manager Name & Selected Franchise Summary */}
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor={managerInputId}
                  className="block text-xs font-semibold uppercase tracking-wider text-slate-400"
                >
                  Manager Name
                </label>
                <input
                  id={managerInputId}
                  type="text"
                  value={managerName}
                  maxLength={28}
                  onChange={(e) => onManagerNameChange(e.target.value)}
                  placeholder="Enter your director name"
                  className="mt-1.5 w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3.5 py-2.5 text-sm font-medium text-white placeholder:text-slate-500"
                />
              </div>
              <div className="flex items-center gap-3 rounded-xl border border-slate-700/80 bg-slate-900/75 px-4 py-2.5">
                <TeamBadge franchise={userFranchise} size="md" />
                <div className="min-w-0">
                  <div className="truncate font-display text-lg font-bold text-white">
                    {activeFranchise.name}
                  </div>
                  <div className="text-xs text-amber-300/90">
                    “{activeFranchise.motto}” • {activeFranchise.city}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 10 Franchise Picker */}
          <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Select Your Franchise
              </h2>
              <span className="text-[11px] text-slate-400">10 IPL Teams</span>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5 lg:grid-cols-2 xl:grid-cols-5">
              {FRANCHISES.map((f) => {
                const selected = f.code === userFranchise;
                return (
                  <button
                    key={f.code}
                    type="button"
                    onClick={() => onSelectFranchise(f.code)}
                    aria-pressed={selected}
                    className={`flex flex-col items-center gap-1 rounded-xl border p-2 text-center transition ${
                      selected
                        ? 'border-amber-400 bg-amber-500/15 shadow-lg shadow-amber-500/10'
                        : 'border-slate-800 bg-slate-900/60 hover:border-slate-600'
                    }`}
                  >
                    <TeamBadge franchise={f.code} size="sm" />
                    <span className="text-[11px] font-bold text-white">{f.code}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Primary 9 Dashboard Tiles */}
      <section aria-label="Main Menu Actions" className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {/* 1. Play Solo */}
        <button
          type="button"
          onClick={onPlaySolo}
          className="broadcast-card group flex flex-col justify-between rounded-2xl p-5 text-left transition hover:-translate-y-0.5 hover:border-amber-400/60"
        >
          <div className="flex items-start justify-between">
            <div className="rounded-xl bg-amber-500/20 p-3 text-amber-300">
              <Gavel className="h-6 w-6" aria-hidden="true" />
            </div>
            <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-300">
              Offline Ready
            </span>
          </div>
          <div className="mt-4">
            <h2 className="font-display text-2xl font-bold text-white group-hover:text-amber-300">
              Play Solo
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              Challenge 9 distinct AI managers across Mega Auction, Sprint 5, or All-Time Legends.
            </p>
          </div>
        </button>

        {/* 2. Create Auction */}
        <button
          type="button"
          onClick={onCreateAuction}
          className="broadcast-card group flex flex-col justify-between rounded-2xl p-5 text-left transition hover:-translate-y-0.5 hover:border-sky-400/60"
        >
          <div className="flex items-start justify-between">
            <div className="rounded-xl bg-sky-500/20 p-3 text-sky-300">
              <Users className="h-6 w-6" aria-hidden="true" />
            </div>
            <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-bold text-sky-300">
              Socket.IO Live
            </span>
          </div>
          <div className="mt-4">
            <h2 className="font-display text-2xl font-bold text-white group-hover:text-sky-300">
              Create Auction
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              Host a private multiplayer room with invite link, custom timer, and AI seat-fill.
            </p>
          </div>
        </button>

        {/* 3. Join Auction */}
        <button
          type="button"
          onClick={onJoinAuction}
          className="broadcast-card group flex flex-col justify-between rounded-2xl p-5 text-left transition hover:-translate-y-0.5 hover:border-sky-400/60"
        >
          <div className="flex items-start justify-between">
            <div className="rounded-xl bg-indigo-500/20 p-3 text-indigo-300">
              <Link2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] font-semibold text-slate-300">
              Room Code
            </span>
          </div>
          <div className="mt-4">
            <h2 className="font-display text-2xl font-bold text-white group-hover:text-indigo-300">
              Join Auction
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              Enter a 6-character room code or browse active live rooms and persistent history.
            </p>
          </div>
        </button>

        {/* 4. Continue Saved Game */}
        <div className="broadcast-card flex flex-col justify-between rounded-2xl p-5">
          <div className="flex items-start justify-between">
            <div className="rounded-xl bg-emerald-500/20 p-3 text-emerald-300">
              <Play className="h-6 w-6" aria-hidden="true" />
            </div>
            {hasSavedProgress && savedGame ? (
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-300">
                {savedGame.userFranchise} • {AUCTION_MODE_RULES[savedGame.auctionMode].label}
              </span>
            ) : (
              <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] text-slate-400">
                No Save Found
              </span>
            )}
          </div>
          <div className="mt-4">
            <h2 className="font-display text-2xl font-bold text-white">Continue Saved Game</h2>
            <p className="mt-1 text-xs text-slate-300">
              {hasSavedProgress && savedGame
                ? `Resume ${savedGame.managerName}'s career (saved ${new Date(
                    savedGame.savedAt
                  ).toLocaleTimeString()}).`
                : 'Auto-save preserves your auction progress, squads, and season automatically.'}
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                disabled={!hasSavedProgress}
                onClick={onContinueSaved}
                className="flex-1 rounded-xl bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
              >
                Resume Game
              </button>
              {hasSavedProgress && (
                <button
                  type="button"
                  onClick={onResetSave}
                  title="Reset Saved Game"
                  aria-label="Reset saved game"
                  className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* 5. My Squads */}
        <button
          type="button"
          onClick={onOpenSquads}
          className="broadcast-card group flex flex-col justify-between rounded-2xl p-5 text-left transition hover:-translate-y-0.5 hover:border-amber-400/50"
        >
          <div className="flex items-start justify-between">
            <div className="rounded-xl bg-purple-500/20 p-3 text-purple-300">
              <Shield className="h-6 w-6" aria-hidden="true" />
            </div>
            <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] text-slate-300">
              XI &amp; Trades
            </span>
          </div>
          <div className="mt-4">
            <h2 className="font-display text-2xl font-bold text-white group-hover:text-purple-300">
              My Squads
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              Set Playing XI, batting order, captain, Impact Player pool, bowling plans, and trades.
            </p>
          </div>
        </button>

        {/* 6. Tournament Simulator */}
        <button
          type="button"
          onClick={onOpenTournament}
          className="broadcast-card group flex flex-col justify-between rounded-2xl p-5 text-left transition hover:-translate-y-0.5 hover:border-amber-400/50"
        >
          <div className="flex items-start justify-between">
            <div className="rounded-xl bg-amber-500/20 p-3 text-amber-300">
              <Trophy className="h-6 w-6" aria-hidden="true" />
            </div>
            <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] text-slate-300">
              74-Match Season
            </span>
          </div>
          <div className="mt-4">
            <h2 className="font-display text-2xl font-bold text-white group-hover:text-amber-300">
              Tournament Simulator
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              Watch live ball-by-ball matches, track NRR, Orange/Purple Caps, MVP, and Playoffs.
            </p>
          </div>
        </button>

        {/* 7. Player Database */}
        <button
          type="button"
          onClick={onOpenDatabase}
          className="broadcast-card group flex flex-col justify-between rounded-2xl p-5 text-left transition hover:-translate-y-0.5 hover:border-sky-400/50"
        >
          <div className="flex items-start justify-between">
            <div className="rounded-xl bg-cyan-500/20 p-3 text-cyan-300">
              <Database className="h-6 w-6" aria-hidden="true" />
            </div>
            <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] text-slate-300">
              525+ Profiles
            </span>
          </div>
          <div className="mt-4">
            <h2 className="font-display text-2xl font-bold text-white group-hover:text-cyan-300">
              Player Database
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              Explore modern IPL &amp; All-Time Legends pools, filter by role, or import Cricsheet JSON.
            </p>
          </div>
        </button>

        {/* 8. How to Play */}
        <button
          type="button"
          onClick={onOpenHowToPlay}
          className="broadcast-card group flex flex-col justify-between rounded-2xl p-5 text-left transition hover:-translate-y-0.5 hover:border-slate-500"
        >
          <div className="flex items-start justify-between">
            <div className="rounded-xl bg-teal-500/20 p-3 text-teal-300">
              <BookOpen className="h-6 w-6" aria-hidden="true" />
            </div>
            <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] text-slate-300">
              Rules &amp; Guide
            </span>
          </div>
          <div className="mt-4">
            <h2 className="font-display text-2xl font-bold text-white group-hover:text-teal-300">
              How to Play
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              Auction increments, purse reservation, Impact Player rules, Sprint 5 format, and NRR.
            </p>
          </div>
        </button>

        {/* 9. Settings */}
        <button
          type="button"
          onClick={onOpenSettings}
          className="broadcast-card group flex flex-col justify-between rounded-2xl p-5 text-left transition hover:-translate-y-0.5 hover:border-slate-500"
        >
          <div className="flex items-start justify-between">
            <div className="rounded-xl bg-slate-700/50 p-3 text-slate-200">
              <Settings className="h-6 w-6" aria-hidden="true" />
            </div>
            <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] text-slate-300">
              Preferences
            </span>
          </div>
          <div className="mt-4">
            <h2 className="font-display text-2xl font-bold text-white group-hover:text-amber-300">
              Settings
            </h2>
            <p className="mt-1 text-xs text-slate-300">
              Configure audio cues, animations, default bid timer, IPL season rules, and data reset.
            </p>
          </div>
        </button>
      </section>
    </div>
  );
};
