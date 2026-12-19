import React from 'react';
import {
  Database,
  Gavel,
  Home,
  Settings,
  Shield,
  Trophy,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { FRANCHISE_MAP } from '@shared/constants';
import type { FranchiseCode } from '@shared/types';
import { TeamBadge } from './TeamBadge';

export type AppView =
  | 'menu'
  | 'auction'
  | 'multiplayer'
  | 'squads'
  | 'tournament'
  | 'match'
  | 'database'
  | 'howtoplay'
  | 'settings';

interface NavbarProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
  managerName: string;
  userFranchise: FranchiseCode;
  hasAuction: boolean;
  hasTournament: boolean;
  isMultiplayer: boolean;
  mpConnected: boolean;
  roomCode?: string | null;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentView,
  onNavigate,
  managerName,
  userFranchise,
  hasAuction,
  hasTournament,
  isMultiplayer,
  mpConnected,
  roomCode,
}) => {
  const navItems: Array<{
    id: AppView;
    label: string;
    icon: React.ReactNode;
    disabled?: boolean;
  }> = [
    { id: 'menu', label: 'Dashboard', icon: <Home className="h-4 w-4" aria-hidden="true" /> },
    {
      id: isMultiplayer ? 'multiplayer' : 'auction',
      label: isMultiplayer ? `Room ${roomCode ?? ''}` : 'Auction',
      icon: <Gavel className="h-4 w-4" aria-hidden="true" />,
      disabled: !hasAuction && !isMultiplayer,
    },
    {
      id: 'squads',
      label: 'My Squads',
      icon: <Shield className="h-4 w-4" aria-hidden="true" />,
      disabled: !hasAuction,
    },
    {
      id: 'tournament',
      label: 'Tournament',
      icon: <Trophy className="h-4 w-4" aria-hidden="true" />,
      disabled: !hasAuction && !hasTournament,
    },
    {
      id: 'database',
      label: 'Players',
      icon: <Database className="h-4 w-4" aria-hidden="true" />,
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: <Settings className="h-4 w-4" aria-hidden="true" />,
    },
  ];

  const franchise = FRANCHISE_MAP[userFranchise];

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#080d1a]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5">
        <button
          type="button"
          onClick={() => onNavigate('menu')}
          className="flex items-center gap-2.5 text-left"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 to-amber-600 font-display text-lg font-extrabold text-slate-950 shadow-lg shadow-amber-500/20">
            CP
          </span>
          <div>
            <span className="block font-display text-lg font-bold leading-none text-white">
              CRIC<span className="text-amber-400">PREMIER</span>
            </span>
            <span className="text-[10px] font-medium uppercase tracking-widest text-sky-400">
              Auction &amp; League Sim
            </span>
          </div>
        </button>

        <nav aria-label="Primary" className="flex flex-wrap items-center gap-1">
          {navItems.map((item) => {
            const active =
              currentView === item.id ||
              (currentView === 'match' && item.id === 'tournament');
            return (
              <button
                key={item.id}
                type="button"
                disabled={item.disabled}
                onClick={() => onNavigate(item.id)}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-400/40'
                    : item.disabled
                    ? 'cursor-not-allowed text-slate-600'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {item.icon}
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5">
          {isMultiplayer && (
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                mpConnected
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                  : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
              }`}
            >
              {mpConnected ? (
                <Wifi className="h-3 w-3" aria-hidden="true" />
              ) : (
                <WifiOff className="h-3 w-3" aria-hidden="true" />
              )}
              {mpConnected ? 'Live' : 'Reconnecting'}
            </span>
          )}
          <div className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/80 px-2.5 py-1">
            <TeamBadge franchise={userFranchise} size="xs" />
            <div className="hidden text-right md:block">
              <div className="text-xs font-semibold leading-tight text-white">
                {managerName}
              </div>
              <div className="text-[10px] text-slate-400">{franchise.code} Director</div>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
};
