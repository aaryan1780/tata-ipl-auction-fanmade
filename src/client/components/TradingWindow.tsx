import { useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, Check, ChevronDown, Lock, Search, X } from 'lucide-react';
import { AUCTION_MODE_RULES, FRANCHISES, FRANCHISE_MAP, formatCurrencyLakhs } from '@shared/constants';
import { getOverseasCount } from '@shared/auctionEngine';
import type { AuctionState, FranchiseCode, Player, TradeProposal } from '@shared/types';
import { TeamBadge } from './TeamBadge';
import { PlayerPortrait } from './PlayerPortrait';

export function TradingWindow({ auction, user, players, trades, locked, isHost, allowBotTargets = true, onLock, onSquads, onTrade, onResolveTrade, onSignFreeAgent, onInspect }: {
  auction: AuctionState; user: FranchiseCode; players: ReadonlyMap<string, Player>; trades: TradeProposal[];
  locked: boolean; onLock: () => void; onSquads: () => void;
  isHost: boolean;
  allowBotTargets?: boolean;
  onSignFreeAgent: (id: string) => string; onInspect: (player: Player) => void;
  onTrade: (p: Omit<TradeProposal, 'id' | 'status'>) => { accepted: boolean; reason: string };
  onResolveTrade: (tradeId: string, decision: 'accepted' | 'rejected') => void;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'trades' | 'agents'>('trades');
  const [target, setTarget] = useState<FranchiseCode | ''>('');
  const [offer, setOffer] = useState('');
  const [request, setRequest] = useState('');
  const [cash, setCash] = useState(0);
  const [feedback, setFeedback] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (open) dialog.current?.showModal(); }, [open]);
  const team = auction.teams[user];
  const options = (code: FranchiseCode) => auction.teams[code].roster.map(r => players.get(r.playerId)).filter((p): p is Player => Boolean(p));
  const tradeTargets = FRANCHISES.filter(f => f.code !== user && !auction.teams[f.code].isExcluded && (allowBotTargets || !auction.teams[f.code].isAI));
  const submit = () => {
    if (!target || !offer || !request) return;
    const result = onTrade({ fromFranchise: user, toFranchise: target, offeredPlayerId: offer, requestedPlayerId: request, cashAdjustmentLakhs: cash });
    setFeedback(result.reason);
    if (result.accepted) { setOpen(false); setOffer(''); setRequest(''); setCash(0); }
  };
  return <div className="trading-layout">
    <div className="trading-main">
      <section className="trading-hero"><div><h2><ArrowLeftRight size={20} /> Transfer window</h2>
        <p>Swap players or sign free agents before the season starts.</p></div><span className={locked ? 'locked-pill' : 'open-pill'}>{locked ? 'Locked' : 'Open'}</span>
        <div className="trading-actions"><button className="trade-primary" disabled={locked} onClick={() => { setFeedback(''); setOpen(true); }}><ArrowLeftRight size={16} /> Propose trade</button>
          {isHost && <button disabled={locked} onClick={onLock}><Lock size={16} /> {locked ? 'Trading locked' : 'Lock window'}</button>}</div>
      </section>
      <div className="inventory-tabs"><button aria-pressed={tab === 'trades'} onClick={() => setTab('trades')}>Trades</button>
        <button aria-pressed={tab === 'agents'} onClick={() => setTab('agents')}>Free agents ({auction.unsoldIds.length})</button></div>
      {tab === 'agents' ? <section className="trade-history"><h3>Free agents</h3>{feedback && <p role="status">{feedback}</p>}
        <div className="trade-free-agent-grid">{auction.unsoldIds.map(id => players.get(id)).filter((p): p is Player => Boolean(p)).map(p =>
          <article key={p.id} className="trade-free-agent-card">
            <button type="button" className="trade-agent-overview" onClick={() => onInspect(p)} aria-label={`View ${p.name}`}>
              <PlayerPortrait player={p} />
              <span><strong>{p.name}</strong><small>{p.role} · {p.country}</small></span>
              <b className="trade-agent-ovr">{p.derivedRatings.overall}<small>OVR</small></b>
            </button>
            <div className="trade-agent-footer"><span>Base price <strong>{formatCurrencyLakhs(p.basePriceLakhs)}</strong></span>
              <button type="button" disabled={locked} onClick={() => setFeedback(onSignFreeAgent(p.id))}>Sign player</button></div>
          </article>)}</div>
        {!auction.unsoldIds.length && <p>No free agents available.</p>}</section> :
      <section className="trade-history"><h3>Trade history ({trades.length})</h3>
        {feedback && <p role="status">{feedback}</p>}
        {trades.length ? <div className="trade-history-list">{[...trades].reverse().map(t => {
          const fromPlayer = players.get(t.offeredPlayerId);
          const toPlayer = players.get(t.requestedPlayerId);
          return <article key={t.id} className={`trade-record trade-record-${t.status}`}>
            <header className="trade-record-header">
              <div className="trade-record-route">
                <TeamBadge franchise={t.fromFranchise} size="sm" /><strong>{t.fromFranchise}</strong>
                <ArrowLeftRight size={15} aria-hidden="true" />
                <TeamBadge franchise={t.toFranchise} size="sm" /><strong>{t.toFranchise}</strong>
              </div>
              <span className={`trade-status trade-status-${t.status}`}><i aria-hidden="true" />{t.status === 'pending' ? 'Awaiting response' : t.status}</span>
            </header>
            <div className="trade-record-swap">
              <div><small>{FRANCHISE_MAP[t.fromFranchise].name} offers</small><strong>{fromPlayer?.name ?? 'Player unavailable'}</strong><span>{fromPlayer ? `${fromPlayer.role} · OVR ${fromPlayer.derivedRatings.overall}` : 'Roster entry'}</span></div>
              <ArrowLeftRight className="trade-swap-icon" size={18} aria-hidden="true" />
              <div><small>{FRANCHISE_MAP[t.toFranchise].name} offers</small><strong>{toPlayer?.name ?? 'Player unavailable'}</strong><span>{toPlayer ? `${toPlayer.role} · OVR ${toPlayer.derivedRatings.overall}` : 'Roster entry'}</span></div>
            </div>
            <footer className="trade-record-footer">
              <p>{t.status === 'pending' && t.toFranchise === user ? 'This offer is waiting for your decision.' : t.reason || (t.status === 'pending' ? `Waiting for ${FRANCHISE_MAP[t.toFranchise].name}.` : 'Trade completed.')}</p>
              {t.cashAdjustmentLakhs !== 0 && <span className="trade-record-cash">Cash adjustment · ₹{(t.cashAdjustmentLakhs / 100).toFixed(2)} Cr</span>}
              {t.status === 'pending' && t.toFranchise === user && <div className="trade-response-actions" aria-label={`Decision for ${t.toFranchise} trade offer`}>
                <button type="button" className="trade-primary" onClick={() => onResolveTrade(t.id, 'accepted')}><Check size={14} /> Accept</button>
                <button type="button" onClick={() => onResolveTrade(t.id, 'rejected')}><X size={14} /> Decline</button>
              </div>}
            </footer>
          </article>;
        })}</div> :
          <div className="trade-empty"><strong>No trades yet</strong><p>Swap players or purse cash with another franchise.</p>
            {!locked && <button onClick={() => setOpen(true)}>Propose your first trade</button>}</div>}
      </section>}
      <section className="trade-continue"><div><strong>Done trading?</strong><p>{isHost ? 'Lock the window for everyone, then set your Playing XI.' : 'Set your Playing XI while the host manages the trade window.'}</p></div>
        {isHost ? <button className="trade-primary" disabled={locked} onClick={() => { onLock(); onSquads(); }}><Lock size={16} /> {locked ? 'Trading locked' : 'Lock & continue'}</button>
          : <button onClick={onSquads}>Set my Playing XI</button>}</section>
    </div>
    <aside className="trade-team"><div className="trade-team-heading"><TeamBadge franchise={user} size="md" /><div><small>Your franchise</small><strong>{FRANCHISE_MAP[user].name}</strong></div></div>
      <div className="trade-metrics"><div><small>Purse left</small><strong>{formatCurrencyLakhs(team.purseLakhs)}</strong></div>
        <div><small>Squad</small><strong>{team.roster.length}/{AUCTION_MODE_RULES[auction.config.mode].maxSquad}</strong></div>
        <div><small>Overseas</small><strong>{getOverseasCount(team, players)}</strong></div></div>
      <p>Trades can swap players and purse cash.</p></aside>
    {open && <dialog ref={dialog} className="trade-dialog" aria-labelledby="trade-dialog-title" onCancel={e => { e.preventDefault(); setOpen(false); }}>
      <header><h2 id="trade-dialog-title"><ArrowLeftRight size={20} /> Propose trade offer</h2><button type="button" onClick={() => setOpen(false)} aria-label="Close trade offer"><X size={20} /></button></header>
      <section className="trade-opponent-picker" aria-label="Choose a franchise to trade with">
        <div className="trade-picker-heading"><strong>Choose the other franchise</strong><small>Select a team to build your offer</small></div>
        {tradeTargets.length ? <div className="trade-opponent-grid">{tradeTargets.map(f =>
          <button type="button" key={f.code} aria-pressed={target === f.code}
            className={target === f.code ? 'selected' : ''}
          onClick={() => { setTarget(f.code); setRequest(''); }}>
            <TeamBadge franchise={f.code} size="sm" /><span><strong>{f.code}</strong><small>{f.name}</small><small className="trade-team-player-count">{options(f.code).length} players available</small></span>
            {target === f.code && <Check className="trade-team-selected-check" size={16} aria-hidden="true" />}
          </button>)}</div> : <p className="trade-no-opponents">{allowBotTargets ? 'No other active teams are currently available.' : 'No other player-managed teams are currently available in this room.'}</p>}
      </section>
      {target && <div className="trade-route-card"><div><TeamBadge franchise={user} size="sm" /><span><small>Your franchise</small><strong>{FRANCHISE_MAP[user].name}</strong></span></div>
        <ArrowLeftRight size={18} aria-hidden="true" /><div><TeamBadge franchise={target} size="sm" /><span><small>Trade with</small><strong>{FRANCHISE_MAP[target].name}</strong></span></div></div>}
      <div className="trade-fields">
        <TradePlayerPicker title="Your offer" hint={`${FRANCHISE_MAP[user].name} gives`} players={options(user)} selectedId={offer} onSelect={setOffer} />
        <TradePlayerPicker title="Your request" hint={target ? `${FRANCHISE_MAP[target].name} gives` : 'Choose a team first'} players={target ? options(target) : []} selectedId={request} onSelect={setRequest} disabled={!target} />
      </div>
      <div className="trade-cash"><label>Purse cash adjustment <strong>₹{(cash / 100).toFixed(2)} Cr</strong>
        <input type="range" min={-500} max={1000} step={25} value={cash} onChange={e => setCash(Number(e.target.value))} /></label>
        <div><span>Ask for cash</span><span>Even swap</span><span>Offer cash</span></div></div>
      {!target && <p className="trade-warning">Select a franchise.</p>}
      <footer><button type="button" onClick={() => setOpen(false)}>Cancel</button><button type="button" className="trade-primary" disabled={!target || !offer || !request} onClick={submit}>Send trade proposal</button></footer>
    </dialog>}
  </div>;
}

function TradePlayerPicker({ title, hint, players, selectedId, onSelect, disabled = false }: {
  title: string; hint: string; players: Player[]; selectedId: string; onSelect: (playerId: string) => void; disabled?: boolean;
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [search, setSearch] = useState('');
  const selected = players.find((player) => player.id === selectedId);
  const filtered = players.filter((player) => `${player.name} ${player.role} ${player.country}`.toLowerCase().includes(search.trim().toLowerCase()));
  return <section className={`trade-player-picker${disabled ? ' disabled' : ''}`}>
    <div className="trade-player-picker-heading"><strong>{title}</strong><small>{hint}</small></div>
    {selected ? <div className="trade-selected-player"><PlayerPortrait player={selected} /><span><strong>{selected.name}</strong><small>{selected.role} · OVR {selected.derivedRatings.overall}</small></span>
      <button type="button" onClick={() => { setPickerOpen(true); setSearch(''); }}>Change</button></div>
      : null}
    {(!selected || pickerOpen) && <div className="trade-player-options">
      <button type="button" className="trade-player-select" disabled={disabled || !players.length} aria-expanded={pickerOpen}
        onClick={() => { setPickerOpen(value => !value); setSearch(''); }}>
        <span>{selected ? 'Choose a different player' : disabled ? 'Select a team first' : players.length ? 'Choose a player' : 'No players available'}</span>
        <ChevronDown size={18} aria-hidden="true" />
      </button>
      {pickerOpen && <div className="trade-player-menu">
        <label className="trade-player-search"><Search size={16} aria-hidden="true" /><input autoComplete="off" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search player or role" aria-label={`Search ${title.toLowerCase()} players`} /></label>
        <div className="trade-player-results" role="listbox" aria-label={`${title} player choices`}>
          {filtered.map(player => <button type="button" role="option" aria-selected={selectedId === player.id} key={player.id}
            onClick={() => { onSelect(player.id); setPickerOpen(false); setSearch(''); }}>
            <PlayerPortrait player={player} />
            <span><strong>{player.name}</strong><small>{player.role} · {player.country}</small></span>
            <b>{player.derivedRatings.overall}<small>OVR</small></b>
          </button>)}
          {!filtered.length && <p className="trade-player-no-results">No players match that search.</p>}
        </div>
      </div>}
      {!pickerOpen && <p>{players.length ? `${players.length} players available · choose one to review` : 'This squad has no available players.'}</p>}
    </div>}
  </section>;
}
