import React, { useMemo, useState } from 'react';
import { AlertCircle, ArrowUpDown, Search, Upload } from 'lucide-react';
import { ALL_PLAYING_ROLES, FRANCHISES, formatCurrencyLakhs } from '@shared/constants';
import {
  filterPlayers,
  importCricsheetMatchesIntoPlayers,
  sortPlayers,
  type CricsheetMatchJSON,
  type PlayerSortField,
} from '@shared/playerDb';
import type { FranchiseCode, Player, PlayingRole } from '@shared/types';

interface PlayerDatabaseViewProps {
  players: Player[];
  onPlayersUpdated: (updated: Player[]) => void;
  onInspectPlayer: (player: Player) => void;
}

export const PlayerDatabaseView: React.FC<PlayerDatabaseViewProps> = ({
  players,
  onPlayersUpdated,
  onInspectPlayer,
}) => {
  const [search, setSearch] = useState('');
  const [pool, setPool] = useState<'all' | 'modern' | 'legends'>('all');
  const [role, setRole] = useState<PlayingRole | 'all'>('all');
  const [country, setCountry] = useState<string>('all');
  const [season, setSeason] = useState<number | 'all'>('all');
  const [franchise, setFranchise] = useState<FranchiseCode | 'all'>('all');
  const [battingHand, setBattingHand] = useState<'all' | 'Right-hand' | 'Left-hand'>('all');
  const [bowlingCategory, setBowlingCategory] = useState<'all' | 'pace' | 'spin' | 'none'>('all');
  const [overseas, setOverseas] = useState<'all' | 'domestic' | 'overseas'>('all');
  const [sortField, setSortField] = useState<PlayerSortField>('overall');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [importMsg, setImportMsg] = useState<string | null>(null);

  const countries = useMemo(
    () => Array.from(new Set(players.map((p) => p.country))).sort(),
    [players]
  );

  const filtered = useMemo(() => {
    const f = filterPlayers(players, {
      search,
      pool,
      role,
      country,
      season,
      franchise, battingHand, bowlingCategory, overseas,
    });
    return sortPlayers(f, { field: sortField, direction: sortDir });
  }, [players, search, pool, role, country, season, franchise, battingHand, bowlingCategory, overseas, sortField, sortDir]);

  const toggleSort = (field: PlayerSortField) => {
    if (sortField === field) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortField(field);
      setSortDir(field === 'name' ? 'asc' : 'desc');
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    try {
      const matches: CricsheetMatchJSON[] = [];
      for (const file of Array.from(files)) {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (Array.isArray(parsed)) matches.push(...parsed);
        else matches.push(parsed);
      }
      const res = importCricsheetMatchesIntoPlayers(players, matches);
      onPlayersUpdated(res.updatedPlayers);
      setImportMsg(
        `Imported ${res.processedMatches} Cricsheet match file(s) — updated verified stats & calibrated ratings for ${res.matchedCount} players.`
      );
    } catch (err) {
      setImportMsg(`Import failed: ${(err as Error).message}`);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      <div className="broadcast-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-sky-400">
              Scouting &amp; Data Provenance
            </div>
            <h1 className="text-3xl font-extrabold text-white">
              Player Database ({filtered.length} / {players.length})
            </h1>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/15 px-4 py-2 text-xs font-bold text-sky-300 hover:bg-sky-500/25">
            <Upload className="h-4 w-4" aria-hidden="true" />
            Import Cricsheet Match JSON
            <input
              type="file"
              accept=".json"
              multiple
              onChange={handleFileUpload}
              className="sr-only"
            />
          </label>
        </div>

        {/* Honesty / Provenance Banner */}
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
          <div>
            <strong>Starter Dataset Transparency:</strong> Biographical roles and base prices are
            included without fabricating historical stats. Gameplay ratings labeled{' '}
            <span className="rounded bg-amber-400/20 px-1 font-bold">EST</span> are estimated
            baselines; missing career/phase/matchup numbers remain explicitly marked{' '}
            <em>Missing</em> until you import Cricsheet JSON match logs above (attribution:{' '}
            <code>cricsheet.org</code>).
          </div>
        </div>

        {importMsg && (
          <div className="mt-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-300">
            {importMsg}
          </div>
        )}

        {/* Filters */}
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search players by name, role, country, or team"
              placeholder="Search name, team (MI, CSK...), role..."
              className="w-full rounded-xl border border-slate-700 bg-slate-900 py-2 pl-9 pr-3 text-xs text-white placeholder:text-slate-500"
            />
          </div>

          <select
            aria-label="Filter by pool"
            value={pool}
            onChange={(e) => setPool(e.target.value as 'all' | 'modern' | 'legends')}
            className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
          >
            <option value="all">All Pools (Modern + Legends)</option>
            <option value="modern">Modern IPL (2023–2025)</option>
            <option value="legends">All-Time Legends</option>
          </select>

          <select
            aria-label="Filter by role"
            value={role}
            onChange={(e) => setRole(e.target.value as PlayingRole | 'all')}
            className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
          >
            <option value="all">All 12 Roles</option>
            {ALL_PLAYING_ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-2">
            <select
              aria-label="Filter by country"
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className="rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-white"
            >
              <option value="all">All Countries</option>
              {countries.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by season"
              value={season}
              onChange={(e) =>
                setSeason(e.target.value === 'all' ? 'all' : Number(e.target.value))
              }
              className="rounded-xl border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-white"
            >
              <option value="all">All Seasons</option>
              <option value="2025">2025</option>
              <option value="2024">2024</option>
              <option value="2023">2023</option>
            </select>
          </div>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          <select aria-label="Franchise" value={franchise} onChange={e => setFranchise(e.target.value as FranchiseCode | 'all')} className="rounded-xl border border-slate-700 bg-slate-900 p-2 text-sm">
            <option value="all">All franchises</option>
            {FRANCHISES.map(f => <option key={f.code} value={f.code}>{f.name}</option>)}
          </select>
          <select aria-label="Batting hand" value={battingHand} onChange={e => setBattingHand(e.target.value as typeof battingHand)} className="rounded-xl border border-slate-700 bg-slate-900 p-2 text-sm">
            <option value="all">All batting hands</option><option value="Right-hand">Right-hand</option><option value="Left-hand">Left-hand</option>
          </select>
          <select aria-label="Bowling category" value={bowlingCategory} onChange={e => setBowlingCategory(e.target.value as typeof bowlingCategory)} className="rounded-xl border border-slate-700 bg-slate-900 p-2 text-sm">
            <option value="all">All bowling types</option><option value="pace">Pace</option><option value="spin">Spin</option><option value="none">None</option>
          </select>
          <select aria-label="Eligibility" value={overseas} onChange={e => setOverseas(e.target.value as typeof overseas)} className="rounded-xl border border-slate-700 bg-slate-900 p-2 text-sm">
            <option value="all">All eligibility</option><option value="domestic">Domestic</option><option value="overseas">Overseas</option>
          </select>
          <select aria-label="Sort players" value={sortField} onChange={e => { setSortField(e.target.value as PlayerSortField); setSortDir(e.target.value === 'economy' || e.target.value === 'name' ? 'asc' : 'desc'); }} className="rounded-xl border border-slate-700 bg-slate-900 p-2 text-sm">
            {([['overall','Overall rating'],['runs','Runs'],['wickets','Wickets'],['strikeRate','Strike rate'],['economy','Economy'],['name','Name'],['basePriceLakhs','Base price']] as const).map(([value,label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </div>
      </div>

      {/* Sortable Responsive Table */}
      <div
        tabIndex={0}
        role="region"
        aria-labelledby="player-db-caption"
        className="table-wrapper broadcast-card mt-4 max-h-[620px] rounded-2xl"
      >
        <table className="w-full min-w-[780px] text-left text-xs">
          <caption id="player-db-caption" className="visually-hidden">
            IPL and All-Time Legends Player Database
          </caption>
          <thead className="sticky top-0 z-10 bg-slate-900 text-slate-300 shadow-sm">
            <tr>
              <th
                scope="col"
                aria-sort={
                  sortField === 'name'
                    ? sortDir === 'asc'
                      ? 'ascending'
                      : 'descending'
                    : undefined
                }
                className="p-0"
              >
                <button
                  type="button"
                  onClick={() => toggleSort('name')}
                  className="flex w-full items-center gap-1 px-3.5 py-3 text-left font-bold hover:text-amber-300"
                >
                  Player <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" className="px-3 py-3">Role</th>
              <th scope="col" className="px-3 py-3">Country</th>
              <th
                scope="col"
                aria-sort={
                  sortField === 'basePriceLakhs'
                    ? sortDir === 'asc'
                      ? 'ascending'
                      : 'descending'
                    : undefined
                }
                className="p-0 text-right"
              >
                <button
                  type="button"
                  onClick={() => toggleSort('basePriceLakhs')}
                  className="flex w-full items-center justify-end gap-1 px-3 py-3 font-bold hover:text-amber-300"
                >
                  Base <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                </button>
              </th>
              <th
                scope="col"
                aria-sort={
                  sortField === 'overall'
                    ? sortDir === 'asc'
                      ? 'ascending'
                      : 'descending'
                    : undefined
                }
                className="p-0 text-right"
              >
                <button
                  type="button"
                  onClick={() => toggleSort('overall')}
                  className="flex w-full items-center justify-end gap-1 px-3 py-3 font-bold hover:text-amber-300"
                >
                  OVR <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" className="px-3 py-3 text-right">BAT / BWL</th>
              <th
                scope="col"
                aria-sort={
                  sortField === 'runs'
                    ? sortDir === 'asc'
                      ? 'ascending'
                      : 'descending'
                    : undefined
                }
                className="p-0 text-right"
              >
                <button
                  type="button"
                  onClick={() => toggleSort('runs')}
                  className="flex w-full items-center justify-end gap-1 px-3 py-3 font-bold hover:text-amber-300"
                >
                  Runs <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                </button>
              </th>
              <th
                scope="col"
                aria-sort={
                  sortField === 'wickets'
                    ? sortDir === 'asc'
                      ? 'ascending'
                      : 'descending'
                    : undefined
                }
                className="p-0 text-right"
              >
                <button
                  type="button"
                  onClick={() => toggleSort('wickets')}
                  className="flex w-full items-center justify-end gap-1 px-3 py-3 font-bold hover:text-amber-300"
                >
                  Wkts <ArrowUpDown className="h-3 w-3" aria-hidden="true" />
                </button>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/80">
            {filtered.slice(0, 150).map((p) => (
              <tr key={p.id} className="hover:bg-slate-800/40">
                <th scope="row" className="px-3.5 py-2.5">
                  <button
                    type="button"
                    onClick={() => onInspectPlayer(p)}
                    className="text-left font-bold text-white hover:text-amber-300"
                  >
                    {p.name}
                  </button>
                  <div className="text-[10px] text-slate-400">
                    {p.pool === 'legends' ? `Legend (${p.era ?? 'Classic'})` : p.auctionSet}
                  </div>
                </th>
                <td className="px-3 py-2.5 text-slate-300">{p.role}</td>
                <td className="px-3 py-2.5">
                  <span className={p.isOverseas ? 'text-sky-300' : 'text-emerald-300'}>
                    {p.country}
                  </span>
                </td>
                <td className="px-3 py-2.5 text-right font-mono-num text-amber-300">
                  {formatCurrencyLakhs(p.basePriceLakhs)}
                </td>
                <td className="px-3 py-2.5 text-right font-mono-num font-bold text-white">
                  {p.derivedRatings.overall}{' '}
                  {p.derivedRatings.isEstimated && (
                    <span className="rounded bg-amber-500/20 px-1 text-[9px] text-amber-300">
                      EST
                    </span>
                  )}
                </td>
                <td className="px-3 py-2.5 text-right font-mono-num">
                  <span className="text-sky-300">{p.derivedRatings.batting}</span> /{' '}
                  <span className="text-emerald-300">{p.derivedRatings.bowling}</span>
                </td>
                <td className="px-3 py-2.5 text-right font-mono-num text-slate-300">
                  {p.historicalStats.runs ?? <span className="italic text-slate-600">Missing</span>}
                </td>
                <td className="px-3 py-2.5 text-right font-mono-num text-slate-300">
                  {p.historicalStats.wickets ?? (
                    <span className="italic text-slate-600">Missing</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};
