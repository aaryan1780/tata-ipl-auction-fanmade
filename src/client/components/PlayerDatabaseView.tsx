import { useMemo, useState } from 'react';
import { Search, Upload } from 'lucide-react';
import { formatCurrencyLakhs } from '@shared/constants';
import { importCricsheetMatchesIntoPlayers, type CricsheetMatchJSON } from '@shared/playerDb';
import type { Player } from '@shared/types';

type Role = 'Batter' | 'Wicket-keeper' | 'All-rounder' | 'Bowler';
function roleOf(p: Player): Role {
  if (p.referenceRole) return p.referenceRole;
  if (p.isWicketkeeper) return 'Wicket-keeper';
  if (p.role.includes('all-rounder')) return 'All-rounder';
  if (p.role.includes('bowler') || p.role.includes('spinner')) return 'Bowler';
  return 'Batter';
}

export function PlayerDatabaseView({ players, onPlayersUpdated, onInspectPlayer }: {
  players: Player[]; onPlayersUpdated: (players: Player[]) => void; onInspectPlayer: (player: Player) => void;
}) {
  const [search, setSearch] = useState('');
  const [role, setRole] = useState<Role | 'all'>('all');
  const [origin, setOrigin] = useState('all');
  const [pool, setPool] = useState<'all' | 'modern' | 'legends'>('all');
  const [message, setMessage] = useState('');
  const [sort, setSort] = useState<'price' | 'name' | 'runs' | 'wickets'>('price');
  const [ascending, setAscending] = useState(false);
  const visible = useMemo(() => {
    const query = search.trim().toLowerCase();
    return players.filter(p => (pool === 'all' || p.pool === pool)
      && (role === 'all' || roleOf(p) === role)
      && (origin === 'all' || (origin === 'overseas') === p.isOverseas)
      && (!query || `${p.name} ${p.country} ${p.role} ${p.auctionSet}`.toLowerCase().includes(query)))
      .sort((a, b) => {
        const result = sort === 'name' ? a.name.localeCompare(b.name)
          : sort === 'price' ? a.basePriceLakhs - b.basePriceLakhs
          : (a.referenceTotals?.[sort] ?? -1) - (b.referenceTotals?.[sort] ?? -1);
        return (ascending ? result : -result) || a.name.localeCompare(b.name);
      });
  }, [players, search, role, origin, pool, sort, ascending]);
  function changeSort(next: typeof sort) {
    if (next === sort) setAscending(v => !v);
    else { setSort(next); setAscending(next === 'name'); }
  }
  async function importFiles(files: FileList | null) {
    if (!files?.length) return;
    try {
      const matches: CricsheetMatchJSON[] = [];
      for (const file of Array.from(files)) {
        const parsed = JSON.parse(await file.text());
        matches.push(...(Array.isArray(parsed) ? parsed : [parsed]));
      }
      const result = importCricsheetMatchesIntoPlayers(players, matches);
      onPlayersUpdated(result.updatedPlayers);
      setMessage(`Updated ${result.matchedCount} profiles from ${result.processedMatches} match files.`);
    } catch { setMessage('Could not read the selected match JSON files.'); }
  }
  return <main className="player-list-page">
    <p className="list-breadcrumb">Home / Player list</p>
    <h1>IPL Auction Player List &amp; Base Prices</h1>
    <p className="list-description">Explore the modern and all-time legends pools. Each player has a role, country, base price and auction set.</p>
    <div className="list-pool-cards">
      {(['modern', 'legends'] as const).map(p => {
        const group = players.filter(x => x.pool === p);
        return <button key={p} className="list-pool-card" aria-pressed={pool === p} onClick={() => setPool(pool === p ? 'all' : p)}>
          <span>{p === 'modern' ? 'Modern pool' : 'All-Time Legends pool'}</span>
          <strong>{group.length} <small>players</small></strong>
          <p>{group.filter(x => !x.isOverseas).length} Indian · {group.filter(x => x.isOverseas).length} overseas</p>
          <div>{(['Batter', 'Wicket-keeper', 'All-rounder', 'Bowler'] as const).map(r =>
            <span key={r}><b>{group.filter(x => roleOf(x) === r).length}</b> {r}s</span>)}</div>
        </button>;
      })}
    </div>
    <div className="list-filters">
      <label><Search size={16} /><input type="search" placeholder="Search players" value={search} onChange={e => setSearch(e.target.value)} /></label>
      <select aria-label="Pool" value={pool} onChange={e => setPool(e.target.value as typeof pool)}>
        <option value="all">All pools</option><option value="modern">Modern</option><option value="legends">Legends</option>
      </select>
      <select aria-label="Role" value={role} onChange={e => setRole(e.target.value as typeof role)}>
        <option value="all">All roles</option>{(['Batter', 'Wicket-keeper', 'All-rounder', 'Bowler'] as const).map(r => <option key={r}>{r}</option>)}
      </select>
      <select aria-label="Origin" value={origin} onChange={e => setOrigin(e.target.value)}>
        <option value="all">Indian &amp; overseas</option><option value="india">Indian</option><option value="overseas">Overseas</option>
      </select>
    </div>
    <h2>{pool === 'all' ? 'Player list' : pool === 'modern' ? 'Modern pool' : 'All-Time Legends pool'} · {visible.length} players</h2>
    <div className="list-table-wrap"><table className="list-table">
      <thead><tr><th><button onClick={() => changeSort('name')}>Player</button></th><th>Role</th><th>Country</th>
        <th><button onClick={() => changeSort('price')}>Base price</button></th><th>Set</th><th>Matches</th>
        <th><button onClick={() => changeSort('runs')}>Runs</button></th><th><button onClick={() => changeSort('wickets')}>Wickets</button></th></tr></thead>
      <tbody>{visible.map(p => <tr key={p.id}>
        <th scope="row"><button onClick={() => onInspectPlayer(p)}>{p.name}</button><small>{p.pool === 'legends' ? 'Legends' : 'Modern'}</small></th>
        <td>{roleOf(p)}</td><td>{p.country}{p.isOverseas ? ' ✈' : ''}</td>
        <td>{formatCurrencyLakhs(p.basePriceLakhs)}</td><td>{p.referenceSet ?? p.auctionSet}</td>
        <td>{p.referenceTotals?.matches ?? '—'}</td><td>{p.referenceTotals?.runs?.toLocaleString() ?? '—'}</td>
        <td>{p.referenceTotals?.wickets ?? '—'}</td>
      </tr>)}</tbody>
    </table></div>
    {!visible.length && <p>No players match your filters.</p>}
    <p className="list-source">Public list totals from <a href="https://megaauction.in/player-list" target="_blank" rel="noreferrer">MegaAuction</a>. Detailed profiles include separately sourced statistics.</p>
    <details className="list-import"><summary><Upload size={15} /> Import Cricsheet match JSON</summary>
      <input type="file" accept=".json" multiple onChange={e => void importFiles(e.target.files)} />
      {message && <p role="status">{message}</p>}
    </details>
  </main>;
}
