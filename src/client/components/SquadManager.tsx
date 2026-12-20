import React, { useMemo, useState } from 'react';
import {
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  AUCTION_MODE_RULES,
  FRANCHISES,
  FRANCHISE_MAP,
  formatCurrencyLakhs,
} from '@shared/constants';
import { getOverseasCount } from '@shared/auctionEngine';
import {
  analyzeSquadStrength,
  autoBuildSquadLineup,
  validateSquadLineup,
} from '@shared/squadValidator';
import type {
  AuctionState,
  FranchiseCode,
  Player,
  SquadLineup,
  TradeProposal,
} from '@shared/types';
import { TeamBadge } from './TeamBadge';
import { TradingWindow } from './TradingWindow';
import { PlayerPortrait } from './PlayerPortrait';
import { LineupSlots } from './LineupSlots';

interface SquadManagerProps {
  auctionState: AuctionState;
  userFranchise: FranchiseCode;
  squads: Record<FranchiseCode, SquadLineup>;
  trades: TradeProposal[];
  playerMap: ReadonlyMap<string, Player>;
  onUpdateLineup: (franchise: FranchiseCode, lineup: SquadLineup) => void;
  onProposeTrade: (proposal: Omit<TradeProposal, 'id' | 'status'>) => {
    accepted: boolean;
    reason: string;
  };
  onResolveTrade: (tradeId: string, decision: 'accepted' | 'rejected') => void;
  onInspectPlayer: (player: Player) => void;
  onSignFreeAgent: (playerId: string) => string;
  onLaunchTournament: () => void;
  initialPage?: 'trading' | 'squads' | 'players';
  isHost?: boolean;
  confirmedSquads?: FranchiseCode[];
  tradingLocked?: boolean;
  onConfirmSquad?: (franchise: FranchiseCode) => void;
  onLockTrading?: () => void;
  allowBotTradeTargets?: boolean;
}

export const SquadManager: React.FC<SquadManagerProps> = ({
  auctionState,
  userFranchise,
  squads,
  trades,
  playerMap,
  onUpdateLineup,
  onProposeTrade,
  onResolveTrade,
  onInspectPlayer,
  onSignFreeAgent,
  onLaunchTournament,
  initialPage = 'trading',
  isHost = true,
  confirmedSquads = [],
  tradingLocked = false,
  onConfirmSquad,
  onLockTrading,
  allowBotTradeTargets = true,
}) => {
  const [selectedFranchise, setSelectedFranchise] = useState<FranchiseCode>(userFranchise);
  const [page, setPage] = useState<'trading' | 'squads' | 'players'>(initialPage);
  const [soloLocked, setSoloLocked] = useState(false);
  const locked = onLockTrading ? tradingLocked : soloLocked;

  const activeTeamCount = FRANCHISES.filter(f => !auctionState.teams[f.code].isExcluded).length;
  const unconfirmedCount = FRANCHISES.filter(f => !auctionState.teams[f.code].isExcluded &&
    !auctionState.teams[f.code].isAI && !confirmedSquads.includes(f.code)).length;
  const mode = auctionState.config.mode;
  const rules = AUCTION_MODE_RULES[mode];
  const team = auctionState.teams[selectedFranchise];
  const lineup = squads[selectedFranchise];
  const isEditable = selectedFranchise === userFranchise;

  const validation = useMemo(
    () => validateSquadLineup(lineup, team.roster, playerMap, mode),
    [lineup, team.roster, playerMap, mode]
  );

  const userValidation = useMemo(
    () =>
      validateSquadLineup(
        squads[userFranchise],
        auctionState.teams[userFranchise].roster,
        playerMap,
        mode
      ),
    [squads, userFranchise, auctionState.teams, playerMap, mode]
  );

  const strength = useMemo(
    () => analyzeSquadStrength(lineup, playerMap),
    [lineup, playerMap]
  );

  const xiSet = new Set(lineup.playingXI);
  const rosterPlayers = team.roster.map(r => playerMap.get(r.playerId)).filter((p): p is Player => Boolean(p));
  const teamRatings = useMemo(() => Object.fromEntries(FRANCHISES.map(f =>
    [f.code, analyzeSquadStrength(squads[f.code], playerMap).overallRating]
  )), [squads, playerMap]);

  return (
    <div className="squad-workspace mx-auto max-w-7xl px-4 py-4">
      <nav className="operations-tabs" aria-label="Franchise operations">
        {(['trading', 'simulator', 'squads', 'players'] as const).map(item => <button key={item} type="button"
          aria-pressed={page === item} onClick={() => { if (item === 'simulator') { if (isHost && userValidation.valid && activeTeamCount >= 4 && unconfirmedCount === 0) { onLaunchTournament(); } }
            else setPage(item); }}>{item}</button>)}
      </nav>
      <div className="operations-steps"><span className={page === 'trading' ? 'active' : ''}>1 · Trade</span>
        <span className={page === 'squads' ? 'active' : ''}>2 · Set XI</span><span>3 · Simulate</span></div>
      {page === 'trading' && <TradingWindow auction={auctionState} user={userFranchise} players={playerMap} trades={trades}
        onResolveTrade={onResolveTrade}
        onSignFreeAgent={onSignFreeAgent} onInspect={onInspectPlayer}
        locked={locked} isHost={isHost} allowBotTargets={allowBotTradeTargets} onLock={() => onLockTrading ? onLockTrading() : setSoloLocked(true)} onSquads={() => setPage('squads')} onTrade={onProposeTrade} />}
      {page === 'players' && <div className="inventory-grid">{userRosterPlayersForDisplay(auctionState, userFranchise, playerMap).map(p =>
        <button type="button" key={p.id} className="inventory-card" onClick={() => onInspectPlayer(p)}><PlayerPortrait player={p} />
          <strong>{p.name}</strong><small>{p.role}</small></button>)}</div>}
      {page === 'squads' && <>
      {/* Header */}
      <div className="broadcast-card flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
            Franchise Operations • {rules.label}
          </div>
          <h1 className="text-3xl font-extrabold text-white">Squad &amp; Lineup Manager</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {isHost && <button
            type="button"
            disabled={!userValidation.valid || activeTeamCount < 4 || unconfirmedCount > 0}
            onClick={onLaunchTournament}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/20 hover:brightness-105 disabled:cursor-not-allowed disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500"
          >
            <Trophy className="h-4 w-4" aria-hidden="true" />
            {activeTeamCount < 4 ? 'Four teams required for playoffs' : unconfirmedCount ? `Waiting for ${unconfirmedCount} confirmed lineup${unconfirmedCount === 1 ? '' : 's'}` : 'Start Tournament Season →'}
          </button>}
          {!isHost && <span className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300">Waiting for the host to start the season</span>}
        </div>
      </div>

      {/* Franchise Switcher */}
      <div className="mt-4 flex flex-wrap gap-2">
        {FRANCHISES.filter(f => !auctionState.teams[f.code].isExcluded).map((f) => (
          <button
            key={f.code}
            type="button"
            onClick={() => setSelectedFranchise(f.code)}
            className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
              selectedFranchise === f.code
                ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-600'
            }`}
          >
            <TeamBadge franchise={f.code} size="xs" />
            <span>{f.code} · OVR {teamRatings[f.code]}</span>
            {f.code === userFranchise && (
              <span className="rounded bg-sky-500/20 px-1 text-[9px] text-sky-300">YOU</span>
            )}
          </button>
        ))}
      </div>

      <details className="squad-balance">
        <summary><strong>Match eligibility &amp; balance</strong>
          <span className={validation.valid ? 'balance-valid' : 'balance-warning'}>{validation.valid ? 'Valid lineup' : 'Action needed'}</span>
          <span>BAT {strength.battingRating} · BWL {strength.bowlingRating} · OVR {strength.overallRating}</span>
          <span className="balance-details">Details</span>
        </summary>
        <div className="squad-balance-details">
          {validation.errors.length > 0 && <ul className="text-rose-300">{validation.errors.map(e => <li key={e}>• {e}</li>)}</ul>}
          <p><strong>Strengths</strong> · {strength.strengths.join(' · ') || 'Balanced squad'}</p>
          <p><strong>Watchouts</strong> · {strength.weaknesses.join(' · ') || 'No major gaps detected'}</p>
        </div>
      </details>
      <div className="squad-selection-grid">
        <section className="broadcast-card squad-roster-panel rounded-2xl p-4">
          <header className="lineup-roster-header">
            <div><h2>{FRANCHISE_MAP[selectedFranchise].name} · All Players</h2>
              <small>Purse {formatCurrencyLakhs(team.purseLakhs)} · {team.roster.length} players · {getOverseasCount(team, playerMap)} overseas</small></div>
            {isEditable && <div className="flex gap-2">
              <button type="button" onClick={() => onUpdateLineup(selectedFranchise,
                autoBuildSquadLineup(selectedFranchise, team.roster, playerMap, mode))}><Sparkles size={14} /> Auto-pick</button>
              <button type="button" disabled={!validation.valid || !onConfirmSquad} onClick={() => onConfirmSquad?.(selectedFranchise)}>
                {confirmedSquads.includes(selectedFranchise) ? 'Reconfirm lineup' : 'Confirm lineup'}
              </button>
            </div>}
          </header>
          <div className="lineup-roster-list">{team.roster.map(item => {
            const p = playerMap.get(item.playerId);
            if (!p) return null;
            return <div key={p.id} className="lineup-roster-row" draggable={isEditable}
              onDragStart={e => { e.dataTransfer.setData('text/plain', p.id); e.dataTransfer.effectAllowed = 'move'; }}>
              <PlayerPortrait player={p} />
              <span className="lineup-roster-player-info"><strong>{p.name}</strong><small>{p.role} · {p.country}</small>
                <small className="lineup-roster-price">Bought for {formatCurrencyLakhs(item.purchasePriceLakhs)}</small></span>
              <b className="lineup-roster-ovr">{p.derivedRatings.overall}<small>OVR</small></b>
              {xiSet.has(p.id) && <small className="lineup-roster-xi">Playing XI</small>}
            </div>;
          })}</div>
        </section>
        <LineupSlots key={selectedFranchise} lineup={lineup} players={rosterPlayers} size={rules.playingXISize}
          editable={isEditable} onChange={next => onUpdateLineup(selectedFranchise, next)} />
      </div>
      </>}
    </div>
  );
};

function userRosterPlayersForDisplay(auction: AuctionState, code: FranchiseCode, players: ReadonlyMap<string, Player>) {
  return auction.teams[code].roster.map(r => players.get(r.playerId)).filter((p): p is Player => Boolean(p));
}
