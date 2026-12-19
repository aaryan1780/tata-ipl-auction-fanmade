import React, { useEffect, useId, useRef } from 'react';
import { X, AlertCircle, CheckCircle2 } from 'lucide-react';
import { formatCurrencyLakhs } from '@shared/constants';
import type { Player } from '@shared/types';
import { PlayerPortrait } from './PlayerPortrait';

interface PlayerDetailModalProps {
  player: Player | null;
  onClose: () => void;
}

export const PlayerDetailModal: React.FC<PlayerDetailModalProps> = ({ player, onClose }) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (player && !dlg.open) dlg.showModal();
    else if (!player && dlg.open) dlg.close();
  }, [player]);

  const statOrMissing = (val: number | string | null | undefined, suffix = '') =>
    val === null || val === undefined ? (
      <span className="text-xs italic text-slate-500">Missing</span>
    ) : (
      <span className="font-mono-num font-semibold text-slate-100">
        {val}
        {suffix}
      </span>
    );

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="w-full max-w-3xl overflow-y-auto"
    >
      {player && (
        <div className="p-6">
          <div className="flex items-start justify-between gap-4 border-b border-slate-700/70 pb-4">
            <div className="flex items-center gap-4">
              <PlayerPortrait player={player} showCredit />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 id={titleId} className="text-2xl font-bold text-white">
                    {player.name}
                  </h1>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      player.isOverseas
                        ? 'bg-sky-500/20 text-sky-300 border border-sky-400/30'
                        : 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                    }`}
                  >
                    {player.isOverseas ? `Overseas (${player.country})` : 'Domestic (India)'}
                  </span>
                  <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-xs text-slate-300 border border-slate-700">
                    {player.auctionSet}
                  </span>
                </div>
                <p className="mt-1 text-sm text-slate-300">
                  {player.role} • {player.battingHand} •{' '}
                  {player.bowlingStyle === 'None' ? 'Non-bowler' : player.bowlingStyle}
                  {player.age ? ` • Age ${player.age}` : ''}
                  {player.era ? ` • Era ${player.era}` : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close player details"
              className="rounded-lg border border-slate-700 bg-slate-800/80 p-2 text-slate-300 hover:bg-slate-700 hover:text-white"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {/* Provenance Banner */}
          {player.referenceTotals && <div className="reference-totals">
            <strong>Public list totals</strong>
            <span>Matches {player.referenceTotals.matches ?? '—'}</span>
            <span>Runs {player.referenceTotals.runs?.toLocaleString() ?? '—'}</span>
            <span>Wickets {player.referenceTotals.wickets ?? '—'}</span>
            <a href={player.referenceTotals.source} target="_blank" rel="noreferrer">MegaAuction source</a>
            <small>Totals use the scope published by the source. Detailed statistics below use the profile’s own source.</small>
          </div>}
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-slate-700/80 bg-slate-900/70 p-3 text-xs text-slate-300">
            {player.derivedRatings.isEstimated ? (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
            )}
            <div>
              <span className="font-semibold text-slate-100">
                {player.derivedRatings.isEstimated ? 'Estimated Gameplay Ratings' : 'Cricsheet-Calibrated Ratings'}
              </span>{' '}
              — {player.derivedRatings.ratingSource}.{' '}
              <span className="text-slate-400">
                Source: {(player.domesticT20Stats ?? player.internationalT20Stats ?? player.historicalStats).dataProvenance.source}.
              </span>
            </div>
          </div>

          {/* Ratings Grid */}
          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
            {[
              { label: 'Overall', val: player.derivedRatings.overall, color: 'text-amber-300' },
              { label: 'Batting', val: player.derivedRatings.batting, color: 'text-sky-300' },
              { label: 'Bowling', val: player.derivedRatings.bowling, color: 'text-emerald-300' },
              { label: 'Fielding', val: player.derivedRatings.fielding, color: 'text-purple-300' },
              { label: 'Base Price', val: formatCurrencyLakhs(player.basePriceLakhs), color: 'text-white' },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-xl border border-slate-700/70 bg-slate-800/50 p-3 text-center"
              >
                <div className="text-[11px] uppercase tracking-wider text-slate-400">
                  {item.label}{' '}
                  {item.label !== 'Base Price' && player.derivedRatings.isEstimated && (
                    <span className="text-amber-400/90">(EST)</span>
                  )}
                </div>
                <div className={`mt-1 font-mono-num text-xl font-bold ${item.color}`}>
                  {item.val}
                </div>
              </div>
            ))}
          </div>

          {/* Phase & Matchup Breakdown */}
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-700/70 bg-slate-900/60 p-4">
              <h2 className="text-sm font-bold uppercase tracking-wider text-amber-300">
                Phase Ratings {player.derivedRatings.isEstimated ? '(Estimated)' : ''}
              </h2>
              <dl className="mt-3 grid grid-cols-2 gap-y-2 text-xs">
                <dt className="text-slate-400">Powerplay Bat / Bowl</dt>
                <dd className="text-right font-mono-num text-slate-100">
                  {player.derivedRatings.powerplayBat} / {player.derivedRatings.powerplayBowl}
                </dd>
                <dt className="text-slate-400">Middle Overs Bat / Bowl</dt>
                <dd className="text-right font-mono-num text-slate-100">
                  {player.derivedRatings.middleBat} / {player.derivedRatings.middleBowl}
                </dd>
                <dt className="text-slate-400">Death Overs Bat / Bowl</dt>
                <dd className="text-right font-mono-num text-slate-100">
                  {player.derivedRatings.deathBat} / {player.derivedRatings.deathBowl}
                </dd>
                <dt className="text-slate-400">Recent Form</dt>
                <dd className="text-right font-semibold text-sky-300">
                  {player.derivedRatings.recentForm}
                </dd>
              </dl>
            </div>

            <div className="rounded-xl border border-slate-700/70 bg-slate-900/60 p-4">
              <h2 className="text-sm font-bold uppercase tracking-wider text-sky-300">
                {player.domesticT20Stats ? 'Syed Mushtaq Ali Trophy Statistics' : player.internationalT20Stats ? 'International T20 Statistics' : 'Historical IPL Statistics'}
              </h2>
              <dl className="mt-3 grid grid-cols-2 gap-y-2 text-xs">
                <dt className="text-slate-400">Matches / Innings</dt>
                <dd className="text-right">
                  {statOrMissing((player.domesticT20Stats ?? player.internationalT20Stats ?? player.historicalStats).matches)} /{' '}
                  {statOrMissing((player.domesticT20Stats ?? player.internationalT20Stats ?? player.historicalStats).innings)}
                </dd>
                <dt className="text-slate-400">Runs (Avg / SR)</dt>
                <dd className="text-right">
                  {statOrMissing((player.domesticT20Stats ?? player.internationalT20Stats ?? player.historicalStats).runs)} (
                  {statOrMissing((player.domesticT20Stats ?? player.internationalT20Stats ?? player.historicalStats).battingAvg)} /{' '}
                  {statOrMissing((player.domesticT20Stats ?? player.internationalT20Stats ?? player.historicalStats).strikeRate)})
                </dd>
                <dt className="text-slate-400">50s / 100s / HS</dt>
                <dd className="text-right">
                  {statOrMissing((player.domesticT20Stats ?? player.internationalT20Stats ?? player.historicalStats).fifties)} /{' '}
                  {statOrMissing((player.domesticT20Stats ?? player.internationalT20Stats ?? player.historicalStats).hundreds)} /{' '}
                  {statOrMissing((player.domesticT20Stats ?? player.internationalT20Stats ?? player.historicalStats).highestScore)}
                </dd>
                <dt className="text-slate-400">Wickets (Econ / Best)</dt>
                <dd className="text-right">
                  {statOrMissing((player.domesticT20Stats ?? player.internationalT20Stats ?? player.historicalStats).wickets)} (
                  {statOrMissing((player.domesticT20Stats ?? player.internationalT20Stats ?? player.historicalStats).economy)} /{' '}
                  {statOrMissing((player.domesticT20Stats ?? player.internationalT20Stats ?? player.historicalStats).bestBowling)})
                </dd>
              </dl>
            </div>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <section className="arena-section">
              <h2 className="arena-section-title">Fielding</h2>
              <p className="text-sm text-slate-300">
                Catches {statOrMissing((player.domesticT20Stats ?? player.internationalT20Stats ?? player.historicalStats).catches)} · Run-outs {statOrMissing((player.domesticT20Stats ?? player.internationalT20Stats ?? player.historicalStats).runOuts)} · Stumpings {statOrMissing((player.domesticT20Stats ?? player.internationalT20Stats ?? player.historicalStats).stumpings)}
              </p>
            </section>
            <section className="arena-section">
              <h2 className="arena-section-title">Matchups</h2>
              {Object.entries((player.domesticT20Stats ?? player.internationalT20Stats ?? player.historicalStats).matchupStats).map(([key, split]) => split && (
                <p key={key} className="text-xs text-slate-300">
                  {key} · {statOrMissing(split.balls)} balls · SR {statOrMissing(split.strikeRate)} · Econ {statOrMissing(split.economy)}
                </p>
              ))}
            </section>
          </div>
          {!!(player.domesticT20Stats ?? player.internationalT20Stats ?? player.historicalStats).venueStats?.length && (
            <section className="arena-section mt-4">
              <h2 className="arena-section-title">Venue statistics</h2>
              {(player.domesticT20Stats ?? player.internationalT20Stats ?? player.historicalStats).venueStats?.map(v => (
                <p key={v.venueId} className="text-xs text-slate-300">
                  {v.venueId} · {v.matches} matches · {v.runs} runs · {v.wickets} wickets
                </p>
              ))}
            </section>
          )}
          {(player.domesticT20Stats ?? player.internationalT20Stats ?? player.historicalStats).recentSeasons.length > 0 && (
            <div className="mt-5">
              <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200">
                Imported Season Breakdown
              </h2>
              <div className="table-wrapper mt-2 rounded-xl border border-slate-700/70">
                <table className="w-full text-left text-xs">
                  <caption className="visually-hidden">Season statistics for {player.name}</caption>
                  <thead className="bg-slate-800/80 text-slate-300">
                    <tr>
                      <th scope="col" className="px-3 py-2">Season</th>
                      <th scope="col" className="px-3 py-2">Mat</th>
                      <th scope="col" className="px-3 py-2">Runs</th>
                      <th scope="col" className="px-3 py-2">SR</th>
                      <th scope="col" className="px-3 py-2">Wkts</th>
                      <th scope="col" className="px-3 py-2">Econ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {(player.domesticT20Stats ?? player.internationalT20Stats ?? player.historicalStats).recentSeasons.map((s) => (
                      <tr key={s.season}>
                        <th scope="row" className="px-3 py-2 font-mono-num">{s.season}</th>
                        <td className="px-3 py-2 font-mono-num">{s.matches}</td>
                        <td className="px-3 py-2 font-mono-num">{s.runs ?? '—'}</td>
                        <td className="px-3 py-2 font-mono-num">{s.strikeRate ?? '—'}</td>
                        <td className="px-3 py-2 font-mono-num">{s.wickets ?? '—'}</td>
                        <td className="px-3 py-2 font-mono-num">{s.economy ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="mt-6 flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-slate-800 px-5 py-2 text-sm font-semibold text-slate-100 hover:bg-slate-700"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
};
