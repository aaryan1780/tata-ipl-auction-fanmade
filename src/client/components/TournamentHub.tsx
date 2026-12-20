import React, { useMemo, useState } from 'react';
import {
  Award,
  Crown,
  Flame,
  Play,
  Trophy,
} from 'lucide-react';
import { FRANCHISE_MAP } from '@shared/constants';
import {
  computeTournamentAwards,
  getTournamentFormatSummary,
} from '@shared/tournamentEngine';
import type {
  FranchiseCode,
  Player,
  TournamentFixture,
  TournamentState,
  Venue,
} from '@shared/types';
import { TeamBadge } from './TeamBadge';
import { PlayoffBracket } from './PlayoffBracket';

interface TournamentHubProps {
  tournament: TournamentState;
  userFranchise: FranchiseCode;
  venues: readonly Venue[];
  playerMap: ReadonlyMap<string, Player>;
  onSimulateMatch: (fixtureId: string) => void;
  onSimulateLeague: () => void;
  onWatchMatch: (fixture: TournamentFixture) => void;
  onStartNewTournament: () => void;
  onEndTournament: () => void;
  isHost?: boolean;
}

export const TournamentHub: React.FC<TournamentHubProps> = ({
  tournament,
  userFranchise,
  venues,
  onSimulateMatch,
  onSimulateLeague,
  onWatchMatch,
  onStartNewTournament,
  onEndTournament,
  isHost = true,
}) => {
  const [tab, setTab] = useState<'standings' | 'fixtures' | 'playoffs' | 'leaders'>(
    'standings'
  );
  const [teamFilter, setTeamFilter] = useState<FranchiseCode | 'ALL'>('ALL');

  const awards = useMemo(() => computeTournamentAwards(tournament), [tournament]);
  const venueMap = useMemo(() => new Map(venues.map((v) => [v.id, v])), [venues]);

  const completedCount = tournament.fixtures.filter((f) => f.status === 'completed').length;
  const totalCount = tournament.fixtures.length;
  const leagueFixtures = tournament.fixtures.filter((f) => f.stage === 'league');
  const playoffFixtures = tournament.fixtures.filter((f) => f.stage !== 'league');
  const leagueComplete = leagueFixtures.length > 0 && leagueFixtures.every(f => f.status === 'completed');

  const filteredLeague = leagueFixtures.filter(
    (f) => teamFilter === 'ALL' || f.homeTeam === teamFilter || f.awayTeam === teamFilter
  );

  const topBatters = Object.values(tournament.playerStats)
    .filter((s) => s.runs > 0)
    .sort((a, b) => b.runs - a.runs)
    .slice(0, 10);
  const topBowlers = Object.values(tournament.playerStats)
    .filter((s) => s.wickets > 0)
    .sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded)
    .slice(0, 10);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6">
      {/* Header & Champion Banner */}
      <div className="broadcast-card rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-amber-400">
              {getTournamentFormatSummary(tournament.mode)}
            </div>
            <h1 className="mt-1 text-3xl font-extrabold text-white">
              Tournament Hub{' '}
              <span className="font-mono-num text-lg font-semibold text-sky-300">
                ({completedCount}/{totalCount} Matches)
              </span>
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!leagueComplete && isHost ? (
                <button
                  type="button"
                  onClick={onSimulateLeague}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  Simulate League Stage
                </button>
            ) : tournament.champion && isHost ? (
              <>
                <button
                  type="button"
                  onClick={onStartNewTournament}
                  className="rounded-xl bg-amber-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
                >
                  Start New Season
                </button>
                <button
                  type="button"
                  onClick={onEndTournament}
                  className="rounded-xl border border-rose-400/50 bg-rose-500/10 px-5 py-2 text-xs font-bold text-rose-200 hover:bg-rose-500/20"
                >
                  End Tournament
                </button>
              </>
            ) : tournament.champion ? <span className="text-xs text-slate-300">Waiting for the host to manage the next season</span>
              : <button type="button" onClick={() => setTab('playoffs')} className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950">Playoff Matches</button>}
          </div>
        </div>

        {tournament.champion && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 border-amber-400/60 bg-gradient-to-r from-amber-500/20 via-slate-900 to-sky-500/20 p-5">
            <div className="flex items-center gap-4">
              <TeamBadge franchise={tournament.champion} size="lg" />
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-amber-300">
                  <Crown className="h-4 w-4" aria-hidden="true" />
                  Tournament Champions
                </div>
                <div className="font-display text-3xl font-extrabold text-white">
                  {FRANCHISE_MAP[tournament.champion].name}
                </div>
                {tournament.runnerUp && (
                  <div className="text-xs text-slate-300">
                    Runners-Up: {FRANCHISE_MAP[tournament.runnerUp].name}
                  </div>
                )}
              </div>
            </div>
            <Trophy className="h-12 w-12 text-amber-400" aria-hidden="true" />
          </div>
        )}
      </div>

      {leagueComplete && <PlayoffBracket fixtures={playoffFixtures} isHost={isHost} onSimulate={onSimulateMatch} onWatch={onWatchMatch} />}

      {/* Navigation Tabs */}
      <div className="mt-4 flex flex-wrap gap-2">
        {[
          { id: 'standings' as const, label: 'Points Table & Awards' },
          { id: 'fixtures' as const, label: `League Matches (${leagueFixtures.length})` },
          ...(leagueComplete ? [{ id: 'playoffs' as const, label: 'Playoff Matches' }] : []),
          { id: 'leaders' as const, label: 'Orange & Purple Cap Leaders' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
              tab === item.id
                ? 'bg-amber-500 text-slate-950'
                : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-600'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* TAB 1: POINTS TABLE & AWARDS */}
      {tab === 'standings' && (
        <div className="mt-4 grid gap-5 lg:grid-cols-[1.45fr_1fr]">
          <section className="broadcast-card rounded-2xl p-4">
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-amber-300">
              League Standings (Top 4 Qualify)
            </h2>
            <div className="table-wrapper rounded-xl border border-slate-800">
              <table className="w-full text-left text-xs">
                <caption className="visually-hidden">Tournament Points Table</caption>
                <thead className="bg-slate-800/90 text-slate-300">
                  <tr>
                    <th scope="col" className="px-3 py-2">#</th>
                    <th scope="col" className="px-3 py-2">Team</th>
                    <th scope="col" className="px-2 py-2 text-right">P</th>
                    <th scope="col" className="px-2 py-2 text-right">W</th>
                    <th scope="col" className="px-2 py-2 text-right">L</th>
                    <th scope="col" className="px-2 py-2 text-right">NRR</th>
                    <th scope="col" className="px-3 py-2 text-right">Pts</th>
                    <th scope="col" className="px-3 py-2">Form</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {tournament.pointsTable.map((row, idx) => {
                    const isTop4 = idx < 4;
                    const isUser = row.franchise === userFranchise;
                    return (
                      <tr
                        key={row.franchise}
                        className={`${isTop4 ? 'bg-emerald-500/5' : ''} ${
                          isUser ? 'ring-1 ring-inset ring-sky-400/50' : ''
                        }`}
                      >
                        <td className="px-3 py-2.5 font-mono-num font-bold text-slate-400">
                          {idx + 1}
                        </td>
                        <th scope="row" className="px-3 py-2.5">
                          <div className="flex items-center gap-2">
                            <TeamBadge franchise={row.franchise} size="xs" />
                            <span className="font-bold text-white">{row.franchise}</span>
                            {isUser && (
                              <span className="rounded bg-sky-500/20 px-1 text-[9px] text-sky-300">
                                YOU
                              </span>
                            )}
                          </div>
                        </th>
                        <td className="px-2 py-2.5 text-right font-mono-num">{row.played}</td>
                        <td className="px-2 py-2.5 text-right font-mono-num text-emerald-300">
                          {row.won}
                        </td>
                        <td className="px-2 py-2.5 text-right font-mono-num text-rose-300">
                          {row.lost}
                        </td>
                        <td className="px-2 py-2.5 text-right font-mono-num text-sky-300">
                          {row.nrr >= 0 ? `+${row.nrr.toFixed(3)}` : row.nrr.toFixed(3)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono-num text-sm font-extrabold text-amber-300">
                          {row.points}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex gap-1">
                            {row.form.map((f, i) => (
                              <span
                                key={i}
                                className={`inline-flex h-4 w-4 items-center justify-center rounded text-[9px] font-bold ${
                                  f === 'W'
                                    ? 'bg-emerald-500 text-slate-950'
                                    : f === 'L'
                                    ? 'bg-rose-500/80 text-white'
                                    : 'bg-slate-600 text-white'
                                }`}
                              >
                                {f}
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          {/* Season Awards Cards */}
          <section className="space-y-3">
            {[
              {
                title: 'Orange Cap (Most Runs)',
                stat: awards.orangeCap,
                val: awards.orangeCap ? `${awards.orangeCap.runs} runs` : '—',
                accent: 'border-orange-500/40 bg-orange-500/10 text-orange-300',
              },
              {
                title: 'Purple Cap (Most Wickets)',
                stat: awards.purpleCap,
                val: awards.purpleCap ? `${awards.purpleCap.wickets} wkts` : '—',
                accent: 'border-purple-500/40 bg-purple-500/10 text-purple-300',
              },
              {
                title: 'Most Valuable Player (MVP)',
                stat: awards.mvp,
                val: awards.mvp ? `${Math.round(awards.mvp.mvpPoints)} pts` : '—',
                accent: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
              },
              {
                title: 'Highest Individual Score',
                stat: awards.highestScore,
                val: awards.highestScore
                  ? `${awards.highestScore.highestScore}${
                      awards.highestScore.highestScoreNotOut ? '*' : ''
                    }`
                  : '—',
                accent: 'border-sky-500/40 bg-sky-500/10 text-sky-300',
              },
              {
                title: 'Best Bowling Figures',
                stat: awards.bestBowling,
                val: awards.bestBowling
                  ? `${awards.bestBowling.bestBowlingWickets}/${awards.bestBowling.bestBowlingRuns}`
                  : '—',
                accent: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
              },
              {
                title: 'Most Sixes',
                stat: awards.mostSixes,
                val: awards.mostSixes ? `${awards.mostSixes.sixes} sixes` : '—',
                accent: 'border-pink-500/40 bg-pink-500/10 text-pink-300',
              },
            ].map((card) => (
              <div
                key={card.title}
                className={`rounded-2xl border p-4 ${card.accent}`}
              >
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider opacity-85">
                      {card.title}
                    </div>
                    <div className="mt-0.5 text-base font-bold text-white">
                      {card.stat ? `${card.stat.name} (${card.stat.franchise})` : 'Awaiting matches'}
                    </div>
                  </div>
                  <div className="font-mono-num text-xl font-extrabold">{card.val}</div>
                </div>
              </div>
            ))}

            {tournament.bestPartnership && (
              <div className="broadcast-card rounded-2xl p-4">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                  <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                  Best Partnership
                </div>
                <div className="mt-1 flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">
                    {tournament.bestPartnership.batter1Name} &amp;{' '}
                    {tournament.bestPartnership.batter2Name} ({tournament.bestPartnership.franchise})
                  </span>
                  <span className="font-mono-num text-lg font-extrabold text-amber-300">
                    {tournament.bestPartnership.runs} ({tournament.bestPartnership.balls})
                  </span>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: LEAGUE FIXTURES */}
      {tab === 'fixtures' && (
        <div className="mt-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-400">Filter by team:</span>
            <select
              aria-label="Filter fixtures by franchise"
              value={teamFilter}
              onChange={(e) => setTeamFilter(e.target.value as FranchiseCode | 'ALL')}
              className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
            >
              <option value="ALL">All 10 Franchises</option>
              {tournament.pointsTable.map((r) => (
                <option key={r.franchise} value={r.franchise}>
                  {FRANCHISE_MAP[r.franchise].name} ({r.franchise})
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredLeague.map((fx) => {
              const match = fx.matchState;
              const homeInnings = match?.innings1.battingTeam === fx.homeTeam ? match.innings1
                : match?.innings2?.battingTeam === fx.homeTeam ? match.innings2 : null;
              const awayInnings = match?.innings1.battingTeam === fx.awayTeam ? match.innings1
                : match?.innings2?.battingTeam === fx.awayTeam ? match.innings2 : null;
              const scoreText = (innings: typeof homeInnings) => innings
                ? `${innings.totalRuns}/${innings.wickets} (${Math.floor(innings.legalBalls / 6)}.${innings.legalBalls % 6})`
                : '—';
              return (
              <div
                key={fx.id}
                className={`broadcast-card tournament-fixture-card rounded-2xl p-4 ${
                  fx.homeTeam === userFranchise || fx.awayTeam === userFranchise
                    ? 'fixture-user-match'
                    : ''
                } ${fx.status === 'completed' ? 'fixture-completed' : 'fixture-upcoming'}`}
              >
                <div className="fixture-card-meta">
                  <span className="fixture-match-number">
                    Match {fx.matchNumber} • Round {fx.round}
                  </span>
                  <span>{venueMap.get(fx.venueId)?.city ?? 'League match'}</span>
                </div>

                <div className="fixture-card-teams">
                  <div className={`fixture-card-team ${fx.winner === fx.homeTeam ? 'fixture-winner' : ''}`}>
                    {fx.homeTeam && <TeamBadge franchise={fx.homeTeam} size="sm" />}
                    <span>{fx.homeTeam}</span>
                    <strong>{scoreText(homeInnings)}</strong>
                  </div>
                  <div className={`fixture-card-team fixture-card-team-away ${fx.winner === fx.awayTeam ? 'fixture-winner' : ''}`}>
                    <strong>{scoreText(awayInnings)}</strong>
                    <span>{fx.awayTeam}</span>
                    {fx.awayTeam && <TeamBadge franchise={fx.awayTeam} size="sm" />}
                  </div>
                </div>

                <div className="fixture-card-footer">
                  {fx.status === 'completed' ? (
                    <div className="fixture-result-row">
                      <span className="fixture-result-text">
                        {fx.resultSummary || 'Match completed'}
                      </span>
                      <button
                        type="button"
                        onClick={() => onWatchMatch(fx)}
                        className="fixture-scorecard-button"
                      >
                        Scorecard <span aria-hidden="true">›</span>
                      </button>
                    </div>
                  ) : (
                    <div className="fixture-action-row">
                      {isHost ? <button
                        type="button"
                        onClick={() => onSimulateMatch(fx.id)}
                        className="fixture-sim-button"
                      >
                        <Play className="h-3 w-3" aria-hidden="true" /> Quick Sim
                      </button> : <span className="self-center text-xs text-slate-400">Waiting for host</span>}
                    </div>
                  )}
                </div>
              </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: PLAYOFFS BRACKET */}
      {tab === 'playoffs' && (
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {playoffFixtures.map((fx) => {
            const title =
              fx.stage === 'qualifier1'
                ? 'Qualifier 1 (#1 vs #2)'
                : fx.stage === 'eliminator'
                ? 'Eliminator (#3 vs #4)'
                : fx.stage === 'qualifier2'
                ? 'Qualifier 2 (Loser Q1 vs Winner Elim)'
                : 'Grand Final';
            return (
              <div key={fx.id} className="broadcast-card rounded-2xl p-5">
                <div className="flex items-center justify-between">
                  <span className="font-display text-lg font-bold text-amber-300">{title}</span>
                  <span className="text-xs text-slate-400">{venueMap.get(fx.venueId)?.name}</span>
                </div>

                {fx.homeTeam && fx.awayTeam ? (
                  <>
                    <div className="mt-4 flex items-center justify-around">
                      <div className="flex flex-col items-center gap-1.5">
                        <TeamBadge franchise={fx.homeTeam} size="md" />
                        <span className="font-bold text-white">{fx.homeTeam}</span>
                      </div>
                      <span className="font-display text-xl font-bold text-slate-500">VS</span>
                      <div className="flex flex-col items-center gap-1.5">
                        <TeamBadge franchise={fx.awayTeam} size="md" />
                        <span className="font-bold text-white">{fx.awayTeam}</span>
                      </div>
                    </div>

                    <div className="mt-4 border-t border-slate-800 pt-3">
                      {fx.status === 'completed' ? (
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-emerald-300">
                            {fx.resultSummary}
                          </span>
                          <button
                            type="button"
                            onClick={() => onWatchMatch(fx)}
                            className="rounded-lg bg-slate-800 px-3 py-1 text-xs font-semibold text-sky-300 hover:bg-slate-700"
                          >
                            View Scorecard
                          </button>
                        </div>
                      ) : (
                        <div className="flex gap-2">
                          {isHost ? <button
                            type="button"
                            onClick={() => onSimulateMatch(fx.id)}
                            className="flex-1 rounded-xl bg-amber-500 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
                          >
                            Sim Match
                          </button> : <span className="self-center text-xs text-slate-400">Waiting for host</span>}
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <p className="mt-4 text-xs text-slate-400">
                    Waiting for previous stage matches to complete.
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 4: LEADERS */}
      {tab === 'leaders' && (
        <div className="mt-4 grid gap-5 lg:grid-cols-2">
          <section className="broadcast-card rounded-2xl p-4">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-orange-300">
              <Award className="h-4 w-4" aria-hidden="true" />
              Orange Cap Race (Top Run Scorers)
            </h2>
            <div className="table-wrapper rounded-xl border border-slate-800">
              <table className="w-full text-left text-xs">
                <caption className="visually-hidden">Top Run Scorers</caption>
                <thead className="bg-slate-800/80 text-slate-300">
                  <tr>
                    <th scope="col" className="px-3 py-2">#</th>
                    <th scope="col" className="px-3 py-2">Player</th>
                    <th scope="col" className="px-2 py-2 text-right">M</th>
                    <th scope="col" className="px-2 py-2 text-right">HS</th>
                    <th scope="col" className="px-2 py-2 text-right">6s</th>
                    <th scope="col" className="px-3 py-2 text-right">Runs</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {topBatters.map((p, i) => (
                    <tr key={p.playerId}>
                      <td className="px-3 py-2 font-mono-num text-slate-400">{i + 1}</td>
                      <th scope="row" className="px-3 py-2 font-semibold text-white">
                        {p.name} <span className="text-slate-400">({p.franchise})</span>
                      </th>
                      <td className="px-2 py-2 text-right font-mono-num">{p.matches}</td>
                      <td className="px-2 py-2 text-right font-mono-num">
                        {p.highestScore}
                        {p.highestScoreNotOut ? '*' : ''}
                      </td>
                      <td className="px-2 py-2 text-right font-mono-num">{p.sixes}</td>
                      <td className="px-3 py-2 text-right font-mono-num font-bold text-orange-300">
                        {p.runs}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="broadcast-card rounded-2xl p-4">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-purple-300">
              <Award className="h-4 w-4" aria-hidden="true" />
              Purple Cap Race (Top Wicket Takers)
            </h2>
            <div className="table-wrapper rounded-xl border border-slate-800">
              <table className="w-full text-left text-xs">
                <caption className="visually-hidden">Top Wicket Takers</caption>
                <thead className="bg-slate-800/80 text-slate-300">
                  <tr>
                    <th scope="col" className="px-3 py-2">#</th>
                    <th scope="col" className="px-3 py-2">Player</th>
                    <th scope="col" className="px-2 py-2 text-right">M</th>
                    <th scope="col" className="px-2 py-2 text-right">Best</th>
                    <th scope="col" className="px-2 py-2 text-right">Econ</th>
                    <th scope="col" className="px-3 py-2 text-right">Wkts</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/70">
                  {topBowlers.map((p, i) => {
                    const econ =
                      p.ballsBowled > 0 ? ((p.runsConceded / p.ballsBowled) * 6).toFixed(2) : '—';
                    return (
                      <tr key={p.playerId}>
                        <td className="px-3 py-2 font-mono-num text-slate-400">{i + 1}</td>
                        <th scope="row" className="px-3 py-2 font-semibold text-white">
                          {p.name} <span className="text-slate-400">({p.franchise})</span>
                        </th>
                        <td className="px-2 py-2 text-right font-mono-num">{p.matches}</td>
                        <td className="px-2 py-2 text-right font-mono-num">
                          {p.bestBowlingWickets}/{p.bestBowlingRuns}
                        </td>
                        <td className="px-2 py-2 text-right font-mono-num">{econ}</td>
                        <td className="px-3 py-2 text-right font-mono-num font-bold text-purple-300">
                          {p.wickets}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
