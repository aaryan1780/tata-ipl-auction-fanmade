import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Copy, List, Menu, X, Settings, Sparkles } from 'lucide-react';
import { AUCTION_MODE_RULES, FRANCHISES } from '@shared/constants';
import type { AuctionMode, FranchiseCode } from '@shared/types';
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
  homeFranchise: FranchiseCode;
  onSelectHomeFranchise: (code: FranchiseCode) => void;
  auctionMode: AuctionMode;
  hasAuction: boolean;
  hasTournament: boolean;
  isMultiplayer: boolean;
  mpConnected: boolean;
  roomCode?: string | null;
  onPlay: (mode?: AuctionMode) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentView,
  onNavigate,
  homeFranchise,
  onSelectHomeFranchise,
  auctionMode,
  hasAuction,
  hasTournament,
  isMultiplayer,
  mpConnected,
  roomCode,
  onPlay,
}) => {
  const [copiedCode, setCopiedCode] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [auctionMenuOpen, setAuctionMenuOpen] = useState(false);
  const [teamPickerOpen, setTeamPickerOpen] = useState(false);
  const teamPicker = useRef<HTMLDivElement>(null);
  const teamTrigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!teamPickerOpen) return;
    const dismiss = (event: PointerEvent) => {
      if (!teamPicker.current?.contains(event.target as Node)) setTeamPickerOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setTeamPickerOpen(false);
        teamTrigger.current?.focus();
      }
    };
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', escape);
    };
  }, [teamPickerOpen]);

  const handleCopyCode = () => {
    if (!roomCode) return;
    void navigator.clipboard?.writeText(roomCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const isArena = currentView === 'auction' || currentView === 'multiplayer';

  return (
    <header className="site-header sticky top-0 z-30 h-13 border-b border-[#202632] bg-[#0d1117]/98 backdrop-blur-md">
      <div className="flex h-full items-center justify-between gap-3 px-3 sm:px-4">
        {/* Left: Brand Mark + Arena Console + Room Code */}
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => onNavigate('menu')}
            className="flex shrink-0 items-center gap-1.5 text-left"
            title="VITBPL Auction Dashboard"
          >
            <span className="font-extrabold tracking-tighter text-xl leading-none text-[#ff6b1a]">
              V<span className="text-white">A</span>
            </span>
          </button>

          <span className="hidden h-5 w-px bg-[#262e3c] sm:inline-block" aria-hidden="true" />

          <button
            type="button"
            onClick={() =>
              hasAuction || isMultiplayer
                ? onNavigate(isMultiplayer ? 'multiplayer' : 'auction')
                : onNavigate('menu')
            }
            className="header-brand-title hidden whitespace-nowrap text-sm font-medium text-slate-200 hover:text-white sm:inline-block"
          >
            {isArena ? 'Arena Console' : 'VITBPL Auction'}
          </button>

          {isMultiplayer && roomCode && (
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center gap-1.5 rounded bg-[#181e28] px-2 py-1 text-xs font-bold tracking-wider text-white border border-[#2a3240] hover:border-[#ff6b1a]/60"
              title="Copy room code"
            >
              <span className="font-mono-num">{roomCode}</span>
              {copiedCode ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              )}
            </button>
          )}

          {/* Compact Desktop Quick Nav when outside Arena */}
          {!isArena && (
            <nav aria-label="Primary" className="ml-2 hidden items-center gap-1 2xl:flex">
              <button type="button" className="nav-link" onClick={() => onNavigate('menu')}>Play</button>
              <div className="relative">
                <button type="button" className="nav-link" aria-expanded={auctionMenuOpen}
                  onClick={() => setAuctionMenuOpen(v => !v)}>Auctions ▾</button>
                {auctionMenuOpen && <div className="nav-auction-menu">
                  {(['mega', 'sprint5', 'legends'] as AuctionMode[]).map(m => <button type="button" key={m}
                    onClick={() => { setAuctionMenuOpen(false); onPlay(m); }}>{AUCTION_MODE_RULES[m].label}</button>)}
                </div>}
              </div>
              {[
                { id: 'database' as const, label: 'Player list', disabled: false },
                { id: 'howtoplay' as const, label: 'How to play', disabled: false },
                ...(hasAuction ? [{ id: 'squads' as const, label: 'Squads', disabled: false }] : []),
                ...(hasAuction || hasTournament ? [{ id: 'tournament' as const, label: 'Tournament', disabled: false }] : []),
              ].map((item) => {
                const active =
                  currentView === item.id ||
                  (currentView === 'match' && item.id === 'tournament');
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={item.disabled}
                    onClick={() => onNavigate(item.id)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                      active
                        ? 'bg-[#ff6b1a]/15 text-[#ff6b1a]'
                        : item.disabled
                        ? 'cursor-not-allowed text-slate-600'
                        : 'text-slate-300 hover:bg-[#181e28] hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>
          )}
        </div>

        {/* Right: Mode Badge, Player List Icon, Live Status, Settings */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-3">
          {!isArena && <>
            <button type="button" className="nav-play" onClick={() => onPlay()}>Play now</button>
            <button type="button" className="nav-menu-toggle" aria-label="Toggle navigation" aria-expanded={menuOpen}
              onClick={() => setMenuOpen(v => !v)}>{menuOpen ? <X size={19} /> : <Menu size={19} />}</button>
          </>}
          <span className="hidden items-center gap-1.5 rounded-full border border-[#2a3752] bg-[#141c2c] px-2.5 py-1 text-[11px] font-semibold text-sky-300 sm:inline-flex">
            <Sparkles className="h-3 w-3 text-[#ff6b1a]" aria-hidden="true" />
            {auctionMode === 'mega'
              ? 'Modern'
              : AUCTION_MODE_RULES[auctionMode].label}
          </span>

          <button
            type="button"
            onClick={() => onNavigate('database')}
            aria-label="Open Player Database"
            title="Player Database"
            className="rounded-md p-1.5 text-slate-300 hover:bg-[#1a202a] hover:text-white"
          >
            <List className="h-4 w-4" aria-hidden="true" />
          </button>

          {isMultiplayer && (
            <span
              className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                mpConnected ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  mpConnected ? 'bg-emerald-400' : 'bg-rose-400'
                }`}
              />
              <span className="hidden sm:inline">{mpConnected ? 'Live' : 'Offline'}</span>
            </span>
          )}

          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-slate-300 hover:bg-[#1a202a] hover:text-white"
          >
            <Settings className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Settings</span>
          </button>

          {!isArena && (
            <div className="home-team-picker" ref={teamPicker}>
              <button type="button" ref={teamTrigger} className="home-team-trigger"
                aria-label="Select your home team" aria-expanded={teamPickerOpen} aria-controls="home-team-options"
                onClick={() => setTeamPickerOpen(open => !open)}>
                <TeamBadge franchise={homeFranchise} size="xs" variant="crest" />
                <strong>{homeFranchise}</strong>
                <ChevronDown size={14} className={teamPickerOpen ? 'team-chevron-open' : ''} aria-hidden="true" />
              </button>
              {teamPickerOpen && <div id="home-team-options" className="home-team-options" role="group" aria-label="Home teams">
                <div className="home-team-options-heading">Choose your home team</div>
                {FRANCHISES.map(f => <button type="button" key={f.code} aria-pressed={homeFranchise === f.code}
                  onClick={() => { onSelectHomeFranchise(f.code); setTeamPickerOpen(false); teamTrigger.current?.focus(); }}>
                  <TeamBadge franchise={f.code} size="sm" variant="crest" />
                  <span><strong>{f.name}</strong><small>{f.code}</small></span>
                  {homeFranchise === f.code && <Check size={16} aria-hidden="true" />}
                </button>)}
              </div>}
            </div>
          )}
        </div>
      </div>
      {menuOpen && !isArena && <nav className="site-menu" aria-label="More navigation">
        {([['menu', 'Home'], ['database', 'Player list'], ['howtoplay', 'How to play'], ['squads', 'Squads'], ['tournament', 'Tournament'], ['settings', 'Settings']] as const)
          .filter(([view]) => (view !== 'squads' || hasAuction) && (view !== 'tournament' || hasAuction || hasTournament))
          .map(([view, label]) => <button type="button" key={view} onClick={() => { setMenuOpen(false); onNavigate(view); }}>{label}</button>)}
      </nav>}
    </header>
  );
};
