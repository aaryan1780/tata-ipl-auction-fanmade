import { useEffect, useMemo, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { FRANCHISES, formatCurrencyLakhs } from '@shared/constants';
import type { AuctionState, Player } from '@shared/types';
import { PlayerPortrait } from './PlayerPortrait';
import { TeamBadge } from './TeamBadge';

type InventoryTab = 'upcoming' | 'sold' | 'unsold' | 'leaderboard';

export function AuctionInventory({ auction, players, onClose, onInspect }: {
  auction: AuctionState; players: ReadonlyMap<string, Player>;
  onClose: () => void; onInspect: (player: Player) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<InventoryTab>('upcoming');
  const [search, setSearch] = useState('');
  useEffect(() => { dialog.current?.showModal(); }, []);
  const sold = useMemo(() => new Map(FRANCHISES.flatMap(f =>
    auction.teams[f.code].roster.map(r => [r.playerId, { team: f.code, price: r.purchasePriceLakhs }] as const)
  )), [auction.teams]);
  const upcoming = auction.playerOrder.slice(Math.max(0, auction.currentIndex + (auction.phase === 'bidding' ? 0 : 1)))
    .filter(id => !sold.has(id) && !auction.unsoldIds.includes(id));
  const tabs: { id: InventoryTab; label: string; ids?: string[] }[] = [
    { id: 'upcoming', label: 'Upcoming', ids: upcoming },
    { id: 'sold', label: 'Sold', ids: [...sold.keys()] },
    { id: 'unsold', label: 'Unsold', ids: auction.unsoldIds },
    { id: 'leaderboard', label: 'Leaderboard' },
  ];
  const groups = new Map<string, Player[]>();
  for (const id of tabs.find(t => t.id === tab)?.ids ?? []) {
    const p = players.get(id);
    if (!p || !`${p.name} ${p.role} ${p.auctionSet} ${p.country}`.toLowerCase().includes(search.trim().toLowerCase())) continue;
    const key = tab === 'upcoming' ? p.auctionSet : tab === 'sold' ? 'Sold players' : 'Unsold players';
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  return <dialog ref={dialog} className="auction-inventory" onCancel={e => { e.preventDefault(); onClose(); }}>
    <header className="inventory-header">
      <div><h2>Player inventory</h2><p>Complete player inventory</p></div>
      <label className="inventory-search"><Search size={17} /><input autoFocus value={search}
        onChange={e => setSearch(e.target.value)} placeholder="Search player, role, set..." aria-label="Search inventory" /></label>
      <button type="button" className="inventory-close" onClick={onClose} aria-label="Close inventory"><X size={20} /></button>
    </header>
    <nav className="inventory-tabs" aria-label="Inventory categories">{tabs.map(t =>
      <button type="button" key={t.id} aria-pressed={tab === t.id} onClick={() => setTab(t.id)}>
        {t.label} {t.ids && <span>{t.ids.length}</span>}
      </button>)}</nav>
    <div className="inventory-scroll">
      {tab === 'leaderboard' ? <div className="inventory-leaderboard">
        {[...FRANCHISES].sort((a, b) => auction.teams[b.code].roster.length - auction.teams[a.code].roster.length || auction.teams[b.code].purseLakhs - auction.teams[a.code].purseLakhs).map((f, i) =>
          <div key={f.code}><span>#{i + 1}</span><TeamBadge franchise={f.code} size="sm" /><strong>{f.name}</strong>
            <span>{auction.teams[f.code].roster.length} players</span><span>{formatCurrencyLakhs(auction.teams[f.code].purseLakhs)} left</span></div>)}
      </div> : groups.size ? [...groups.entries()].map(([group, list]) => <section key={group}>
        <h3 className="inventory-group"><span>{group}</span></h3>
        <div className="inventory-grid">{list.map(p => <button type="button" key={p.id} className="inventory-card" onClick={() => onInspect(p)}>
          <PlayerPortrait player={p} /><strong>{p.name}</strong><small>{p.role}</small>
          <b>{sold.has(p.id) && tab === 'sold' ? `${sold.get(p.id)!.team} · ${formatCurrencyLakhs(sold.get(p.id)!.price)}` : formatCurrencyLakhs(p.basePriceLakhs)}</b>
        </button>)}</div>
      </section>) : <p className="inventory-empty">No players found in this category.</p>}
    </div>
  </dialog>;
}
