import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  CheckCircle2,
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
  isViableBowler,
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
  onInspectPlayer: (player: Player) => void;
  onLaunchTournament: () => void;
}

export const SquadManager: React.FC<SquadManagerProps> = ({
  auctionState,
  userFranchise,
  squads,
  trades,
  playerMap,
  onUpdateLineup,
  onProposeTrade,
  onInspectPlayer,
  onLaunchTournament,
}) => {
  const [selectedFranchise, setSelectedFranchise] = useState<FranchiseCode>(userFranchise);
  const [tradeTarget, setTradeTarget] = useState<FranchiseCode>(
    userFranchise === 'CSK' ? 'MI' : 'CSK'
  );
  const [offerPlayerId, setOfferPlayerId] = useState('');
  const [requestPlayerId, setRequestPlayerId] = useState('');
  const [cashAdj, setCashAdj] = useState(0);
  const [tradeFeedback, setTradeFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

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
  const impactSet = new Set(lineup.impactPool);

  const toggleInXI = (playerId: string) => {
    if (!isEditable) return;
    let nextXI = [...lineup.playingXI];
    let nextImpact = lineup.impactPool.filter((id) => id !== playerId);

    if (xiSet.has(playerId)) {
      nextXI = nextXI.filter((id) => id !== playerId);
    } else if (nextXI.length < rules.playingXISize) {
      nextXI.push(playerId);
    }
    onUpdateLineup(selectedFranchise, {
      ...lineup,
      playingXI: nextXI,
      impactPool: nextImpact,
      captainId: nextXI.includes(lineup.captainId ?? '') ? lineup.captainId : nextXI[0] ?? null,
      viceCaptainId: nextXI.includes(lineup.viceCaptainId ?? '')
        ? lineup.viceCaptainId
        : nextXI[1] ?? null,
      wicketkeeperId: nextXI.includes(lineup.wicketkeeperId ?? '')
        ? lineup.wicketkeeperId
        : nextXI.find((id) => playerMap.get(id)?.isWicketkeeper) ?? null,
    });
  };

  const toggleInImpact = (playerId: string) => {
    if (!isEditable || !rules.impactPlayerAllowed || xiSet.has(playerId)) return;
    const nextImpact = impactSet.has(playerId)
      ? lineup.impactPool.filter((id) => id !== playerId)
      : lineup.impactPool.length < 5
      ? [...lineup.impactPool, playerId]
      : lineup.impactPool;
    onUpdateLineup(selectedFranchise, { ...lineup, impactPool: nextImpact });
  };

  const moveBattingOrder = (index: number, delta: -1 | 1) => {
    if (!isEditable) return;
    const target = index + delta;
    if (target < 0 || target >= lineup.playingXI.length) return;
    const nextXI = [...lineup.playingXI];
    [nextXI[index], nextXI[target]] = [nextXI[target], nextXI[index]];
    onUpdateLineup(selectedFranchise, { ...lineup, playingXI: nextXI });
  };

  const toggleSpecialBowler = (field: 'powerplayBowlers' | 'deathBowlers', id: string) => {
    if (!isEditable) return;
    const curr = lineup[field];
    const next = curr.includes(id)
      ? curr.filter((x) => x !== id)
      : curr.length < 3
      ? [...curr, id]
      : curr;
    onUpdateLineup(selectedFranchise, { ...lineup, [field]: next });
  };

  const userRosterPlayers = auctionState.teams[userFranchise].roster
    .map((r) => playerMap.get(r.playerId))
    .filter((p): p is Player => Boolean(p));
  const targetRosterPlayers = auctionState.teams[tradeTarget].roster
    .map((r) => playerMap.get(r.playerId))
    .filter((p): p is Player => Boolean(p));

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      {/* Header */}
      <div className="broadcast-card flex flex-wrap items-center justify-between gap-4 rounded-2xl p-5">
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
            Franchise Operations • {rules.label}
          </div>
          <h1 className="text-3xl font-extrabold text-white">Squad &amp; Lineup Manager</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={!userValidation.valid}
            onClick={onLaunchTournament}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-amber-500/20 hover:brightness-105 disabled:cursor-not-allowed disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500"
          >
            <Trophy className="h-4 w-4" aria-hidden="true" />
            Start Tournament Season →
          </button>
        </div>
      </div>

      {/* Franchise Switcher */}
      <div className="mt-4 flex flex-wrap gap-2">
        {FRANCHISES.map((f) => (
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
            <span>{f.code}</span>
            {f.code === userFranchise && (
              <span className="rounded bg-sky-500/20 px-1 text-[9px] text-sky-300">YOU</span>
            )}
          </button>
        ))}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.25fr_1fr]">
        {/* LEFT: Full Roster + Playing XI Selection */}
        <section className="broadcast-card rounded-2xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div className="flex items-center gap-3">
              <TeamBadge franchise={selectedFranchise} size="md" />
              <div>
                <h2 className="text-xl font-bold text-white">
                  {FRANCHISE_MAP[selectedFranchise].name}
                </h2>
                <p className="text-xs text-slate-400">
                  Purse Left:{' '}
                  <strong className="font-mono-num text-amber-300">
                    {formatCurrencyLakhs(team.purseLakhs)}
                  </strong>{' '}
                  • Squad: {team.roster.length} • Overseas: {getOverseasCount(team, playerMap)}
                </p>
              </div>
            </div>
            {isEditable && (
              <button
                type="button"
                onClick={() =>
                  onUpdateLineup(
                    selectedFranchise,
                    autoBuildSquadLineup(selectedFranchise, team.roster, playerMap, mode)
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-sky-500/15 px-3.5 py-2 text-xs font-bold text-sky-300 hover:bg-sky-500/25"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Auto-Pick Best {rules.playingXISize === 11 ? 'XI' : 'V'}
              </button>
            )}
          </div>

          <div className="table-wrapper mt-4 max-h-[540px] rounded-xl border border-slate-800">
            <table className="w-full text-left text-xs">
              <caption className="visually-hidden">
                Roster for {FRANCHISE_MAP[selectedFranchise].name}
              </caption>
              <thead className="bg-slate-800/90 text-slate-300">
                <tr>
                  <th scope="col" className="px-3 py-2">Player</th>
                  <th scope="col" className="px-3 py-2">Role</th>
                  <th scope="col" className="px-3 py-2">BAT / BWL (EST)</th>
                  <th scope="col" className="px-3 py-2">Price</th>
                  <th scope="col" className="px-3 py-2 text-right">Lineup</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {team.roster.map((item) => {
                  const p = playerMap.get(item.playerId);
                  if (!p) return null;
                  const inXI = xiSet.has(p.id);
                  const inImp = impactSet.has(p.id);
                  return (
                    <tr
                      key={p.id}
                      className={inXI ? 'bg-amber-500/5' : 'hover:bg-slate-800/30'}
                    >
                      <th scope="row" className="px-3 py-2">
                        <button
                          type="button"
                          onClick={() => onInspectPlayer(p)}
                          className="text-left font-semibold text-white hover:text-amber-300"
                        >
                          {p.name}
                        </button>
                        <div className="text-[10px] text-slate-400">
                          {p.country}
                          {p.isOverseas ? ' • OS' : ''}
                          {p.isWicketkeeper ? ' • WK' : ''}
                        </div>
                      </th>
                      <td className="px-3 py-2 text-slate-300">{p.role}</td>
                      <td className="px-3 py-2 font-mono-num">
                        <span className="text-sky-300">{p.derivedRatings.batting}</span> /{' '}
                        <span className="text-emerald-300">{p.derivedRatings.bowling}</span>
                      </td>
                      <td className="px-3 py-2 font-mono-num text-amber-300">
                        {formatCurrencyLakhs(item.purchasePriceLakhs)}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <div className="inline-flex gap-1.5">
                          <button
                            type="button"
                            disabled={!isEditable || (!inXI && lineup.playingXI.length >= rules.playingXISize)}
                            onClick={() => toggleInXI(p.id)}
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                              inXI
                                ? 'bg-amber-500 text-slate-950'
                                : 'border border-slate-700 bg-slate-800 text-slate-300 hover:border-amber-400 disabled:opacity-40'
                            }`}
                          >
                            {inXI ? 'XI ✓' : '+ XI'}
                          </button>
                          {rules.impactPlayerAllowed && !inXI && (
                            <button
                              type="button"
                              disabled={!isEditable}
                              onClick={() => toggleInImpact(p.id)}
                              className={`rounded-lg px-2 py-1 text-[11px] font-semibold transition ${
                                inImp
                                  ? 'bg-sky-500 text-slate-950'
                                  : 'border border-slate-700 bg-slate-900 text-slate-400 hover:border-sky-400 disabled:opacity-40'
                              }`}
                            >
                              {inImp ? 'IMP ✓' : 'IMP'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {/* RIGHT: Batting Order, Roles, Validation & Strength */}
        <div className="space-y-5">
          {/* Validation Status */}
          <section className="broadcast-card rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200">
                Match Eligibility &amp; Balance
              </h2>
              {validation.valid ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-bold text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Valid Lineup
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2.5 py-0.5 text-xs font-bold text-rose-300">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  Action Needed
                </span>
              )}
            </div>

            {validation.errors.length > 0 && (
              <ul className="mt-3 space-y-1 text-xs text-rose-300">
                {validation.errors.map((e) => (
                  <li key={e}>• {e}</li>
                ))}
              </ul>
            )}

            <div className="mt-4 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-2.5">
                <div className="text-[10px] uppercase text-slate-400">Batting</div>
                <div className="font-mono-num text-xl font-bold text-sky-300">
                  {strength.battingRating}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-2.5">
                <div className="text-[10px] uppercase text-slate-400">Bowling</div>
                <div className="font-mono-num text-xl font-bold text-emerald-300">
                  {strength.bowlingRating}
                </div>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-2.5">
                <div className="text-[10px] uppercase text-slate-400">Overall</div>
                <div className="font-mono-num text-xl font-bold text-amber-300">
                  {strength.overallRating}
                </div>
              </div>
            </div>

            <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
              <div>
                <div className="font-semibold text-emerald-300">Strengths</div>
                {strength.strengths.length > 0 ? (
                  <ul className="mt-1 space-y-0.5 text-slate-300">
                    {strength.strengths.map((s) => (
                      <li key={s}>+ {s}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-slate-500">Balanced squad</p>
                )}
              </div>
              <div>
                <div className="font-semibold text-amber-300">Watchouts</div>
                {strength.weaknesses.length > 0 ? (
                  <ul className="mt-1 space-y-0.5 text-slate-300">
                    {strength.weaknesses.map((w) => (
                      <li key={w}>- {w}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-slate-500">No major gaps detected</p>
                )}
              </div>
            </div>
          </section>

          {/* Batting Order & Leadership */}
          <section className="broadcast-card rounded-2xl p-5">
            <h2 className="text-sm font-bold uppercase tracking-wider text-amber-300">
              Batting Order &amp; Roles ({lineup.playingXI.length}/{rules.playingXISize})
            </h2>
            <div className="mt-3 max-h-72 space-y-1.5 overflow-y-auto pr-1">
              {lineup.playingXI.map((pid, idx) => {
                const p = playerMap.get(pid);
                if (!p) return null;
                const isC = lineup.captainId === pid;
                const isVC = lineup.viceCaptainId === pid;
                const isWK = lineup.wicketkeeperId === pid;
                const isPP = lineup.powerplayBowlers.includes(pid);
                const isDeath = lineup.deathBowlers.includes(pid);
                const canBowl = isViableBowler(p);

                return (
                  <div
                    key={pid}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/75 px-2.5 py-1.5 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span className="w-5 font-mono-num text-slate-500">{idx + 1}.</span>
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-white">
                          {p.name}
                          {p.isOverseas && <span className="ml-1 text-[10px] text-sky-300">(OS)</span>}
                        </div>
                        <div className="text-[10px] text-slate-400">{p.role}</div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={!isEditable}
                        onClick={() =>
                          onUpdateLineup(selectedFranchise, { ...lineup, captainId: pid })
                        }
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          isC ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-400'
                        }`}
                        title="Captain"
                      >
                        C
                      </button>
                      <button
                        type="button"
                        disabled={!isEditable}
                        onClick={() =>
                          onUpdateLineup(selectedFranchise, { ...lineup, viceCaptainId: pid })
                        }
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          isVC ? 'bg-sky-500 text-slate-950' : 'bg-slate-800 text-slate-400'
                        }`}
                        title="Vice-Captain"
                      >
                        VC
                      </button>
                      {p.isWicketkeeper && (
                        <button
                          type="button"
                          disabled={!isEditable}
                          onClick={() =>
                            onUpdateLineup(selectedFranchise, { ...lineup, wicketkeeperId: pid })
                          }
                          className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                            isWK ? 'bg-emerald-500 text-slate-950' : 'bg-slate-800 text-slate-400'
                          }`}
                          title="Wicketkeeper"
                        >
                          WK
                        </button>
                      )}
                      {canBowl && (
                        <>
                          <button
                            type="button"
                            disabled={!isEditable}
                            onClick={() => toggleSpecialBowler('powerplayBowlers', pid)}
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              isPP ? 'bg-indigo-500 text-white' : 'bg-slate-800 text-slate-400'
                            }`}
                            title="Powerplay Bowler"
                          >
                            PP
                          </button>
                          <button
                            type="button"
                            disabled={!isEditable}
                            onClick={() => toggleSpecialBowler('deathBowlers', pid)}
                            className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              isDeath ? 'bg-rose-500 text-white' : 'bg-slate-800 text-slate-400'
                            }`}
                            title="Death Bowler"
                          >
                            DT
                          </button>
                        </>
                      )}
                      {isEditable && (
                        <>
                          <button
                            type="button"
                            aria-label={`Move ${p.name} up`}
                            onClick={() => moveBattingOrder(idx, -1)}
                            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                          >
                            <ArrowUp className="h-3 w-3" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            aria-label={`Move ${p.name} down`}
                            onClick={() => moveBattingOrder(idx, 1)}
                            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                          >
                            <ArrowDown className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Pre-Tournament Player Trade Window */}
          <section className="broadcast-card rounded-2xl p-5">
            <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-sky-300">
              <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
              Propose Pre-Tournament Trade
            </h2>
            <div className="mt-3 grid gap-2.5 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-slate-400">Your Player ({userFranchise})</span>
                  <select
                    value={offerPlayerId}
                    onChange={(e) => setOfferPlayerId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
                  >
                    <option value="">Select player...</option>
                    {userRosterPlayers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (OVR {p.derivedRatings.overall})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-slate-400">Partner Franchise</span>
                  <select
                    value={tradeTarget}
                    onChange={(e) => {
                      setTradeTarget(e.target.value as FranchiseCode);
                      setRequestPlayerId('');
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
                  >
                    {FRANCHISES.filter((f) => f.code !== userFranchise).map((f) => (
                      <option key={f.code} value={f.code}>
                        {f.code} — {f.shortName}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-slate-400">Target Player ({tradeTarget})</span>
                  <select
                    value={requestPlayerId}
                    onChange={(e) => setRequestPlayerId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-white"
                  >
                    <option value="">Select target...</option>
                    {targetRosterPlayers.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} (OVR {p.derivedRatings.overall})
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-slate-400">Cash Add-On (Lakhs)</span>
                  <input
                    type="number"
                    step={25}
                    value={cashAdj}
                    onChange={(e) => setCashAdj(Number(e.target.value))}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 font-mono-num text-white"
                  />
                </label>
              </div>

              <button
                type="button"
                disabled={!offerPlayerId || !requestPlayerId}
                onClick={() => {
                  const res = onProposeTrade({
                    fromFranchise: userFranchise,
                    toFranchise: tradeTarget,
                    offeredPlayerId: offerPlayerId,
                    requestedPlayerId: requestPlayerId,
                    cashAdjustmentLakhs: cashAdj,
                  });
                  setTradeFeedback({ ok: res.accepted, msg: res.reason });
                  if (res.accepted) {
                    setOfferPlayerId('');
                    setRequestPlayerId('');
                    setCashAdj(0);
                  }
                }}
                className="rounded-xl bg-sky-500 py-2 font-bold text-slate-950 hover:bg-sky-400 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Submit Trade Offer
              </button>

              {tradeFeedback && (
                <p
                  className={`rounded-lg p-2 text-xs ${
                    tradeFeedback.ok
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-rose-500/15 text-rose-300'
                  }`}
                >
                  {tradeFeedback.msg}
                </p>
              )}

              {trades.length > 0 && (
                <div className="pt-1 text-[11px] text-slate-400">
                  Completed trades this window: {trades.filter((t) => t.status === 'accepted').length}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
