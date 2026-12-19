import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  FastForward,
  Pause,
  Play,
  SkipForward,
  StepForward,
  Zap,
} from 'lucide-react';
import { AUCTION_MODE_RULES, FRANCHISE_MAP } from '@shared/constants';
import {
  applyImpactSubstitution,
  formatOversDisplay,
  getEligibleBowlers,
  simulateCurrentInnings,
  simulateFullMatch,
  stepNextBall,
  stepNextOver,
} from '@shared/matchEngine';
import { canSubstituteImpactPlayer } from '@shared/squadValidator';
import type {
  BallEvent,
  FranchiseCode,
  InningsState,
  MatchState,
  Player,
  Venue,
} from '@shared/types';
import { TeamBadge } from './TeamBadge';

interface MatchViewerProps {
  match: MatchState;
  venue: Venue;
  userFranchise: FranchiseCode;
  playerMap: ReadonlyMap<string, Player>;
  onMatchUpdate: (nextMatch: MatchState) => void;
  onMatchCompleteAndSave: (completedMatch: MatchState) => void;
  onBackToTournament: () => void;
  onBallCue?: (ball: BallEvent) => void;
}

type SpeedMode = 'paused' | '1x' | '2x' | '5x' | '10x';

const SPEED_MS: Record<Exclude<SpeedMode, 'paused'>, number> = {
  '1x': 1100,
  '2x': 550,
  '5x': 220,
  '10x': 100,
};

export const MatchViewer: React.FC<MatchViewerProps> = ({
  match,
  venue,
  userFranchise,
  playerMap,
  onMatchUpdate,
  onMatchCompleteAndSave,
  onBackToTournament,
  onBallCue,
}) => {
  const [speed, setSpeed] = useState<SpeedMode>('paused');
  const [scorecardTab, setScorecardTab] = useState<'live' | 'inn1' | 'inn2'>('live');
  const [selectedBowlerId, setSelectedBowlerId] = useState<string>('');
  const [impactInId, setImpactInId] = useState<string>('');
  const [impactOutId, setImpactOutId] = useState<string>('');
  const [impactMsg, setImpactMsg] = useState<string | null>(null);

  const inn: InningsState = match.currentInnings === 1 ? match.innings1 : match.innings2!;
  const rules = AUCTION_MODE_RULES[match.mode];

  // Auto-play interval when Watch Live / 2x / 5x / 10x active
  useEffect(() => {
    if (speed === 'paused' || match.status === 'completed') return;
    const ms = SPEED_MS[speed];
    const id = setInterval(() => {
      const next = stepNextBall(match, venue, playerMap);
      const activeInn = next.currentInnings === 1 ? next.innings1 : next.innings2!;
      const lastBall = activeInn.allBalls[activeInn.allBalls.length - 1];
      if (lastBall) onBallCue?.(lastBall);
      onMatchUpdate(next);
      if (next.status === 'completed') {
        setSpeed('paused');
        onMatchCompleteAndSave(next);
      }
    }, ms);
    return () => clearInterval(id);
  }, [speed, match, venue, playerMap, onMatchUpdate, onMatchCompleteAndSave, onBallCue]);

  const handleStepBall = () => {
    setSpeed('paused');
    const next = stepNextBall(match, venue, playerMap, selectedBowlerId || undefined);
    setSelectedBowlerId('');
    const activeInn = next.currentInnings === 1 ? next.innings1 : next.innings2!;
    const lastBall = activeInn.allBalls[activeInn.allBalls.length - 1];
    if (lastBall) onBallCue?.(lastBall);
    onMatchUpdate(next);
    if (next.status === 'completed') onMatchCompleteAndSave(next);
  };

  const handleStepOver = () => {
    setSpeed('paused');
    const next = stepNextOver(match, venue, playerMap, selectedBowlerId || undefined);
    setSelectedBowlerId('');
    onMatchUpdate(next);
    if (next.status === 'completed') onMatchCompleteAndSave(next);
  };

  const handleSimInnings = () => {
    setSpeed('paused');
    const next = simulateCurrentInnings(match, venue, playerMap);
    onMatchUpdate(next);
    if (next.status === 'completed') onMatchCompleteAndSave(next);
  };

  const handleSimMatch = () => {
    setSpeed('paused');
    const next = simulateFullMatch(match, venue, playerMap);
    onMatchUpdate(next);
    onMatchCompleteAndSave(next);
  };

  const crr =
    inn.legalBalls > 0 ? ((inn.totalRuns / inn.legalBalls) * 6).toFixed(2) : '0.00';
  const ballsLeft = Math.max(0, inn.maxOvers * 6 - inn.legalBalls);
  const runsNeeded = inn.target ? Math.max(0, inn.target - inn.totalRuns) : 0;
  const rrr =
    inn.inningsNumber === 2 && ballsLeft > 0
      ? ((runsNeeded / ballsLeft) * 6).toFixed(2)
      : '—';

  const latestBall = inn.allBalls[inn.allBalls.length - 1];
  const batWinProb = latestBall ? latestBall.winProbabilityBatting : 50;

  const striker = inn.strikerId ? inn.batters[inn.strikerId] : null;
  const nonStriker = inn.nonStrikerId ? inn.batters[inn.nonStrikerId] : null;
  const currentBowler = inn.currentBowlerId ? inn.bowlers[inn.currentBowlerId] : null;
  const eligibleBowlers = getEligibleBowlers(inn, match.teamXIs[inn.bowlingTeam], playerMap);

  const userCanImpact =
    match.conditions.impactPlayerEnabled &&
    match.status === 'in_progress' &&
    (match.homeTeam === userFranchise || match.awayTeam === userFranchise) &&
    match.impactPools[userFranchise]?.length > 0;

  const renderScorecardTable = (targetInn: InningsState) => {
    const batList = targetInn.battingOrder
      .map((id) => targetInn.batters[id])
      .filter((b): b is NonNullable<typeof b> => Boolean(b));
    const bowlList = Object.values(targetInn.bowlers);

    return (
      <div className="space-y-5">
        <div className="table-wrapper rounded-xl border border-slate-800">
          <table className="w-full text-left text-xs">
            <caption className="bg-slate-900/90 px-4 py-2.5 text-left font-display text-sm font-bold text-amber-300">
              {FRANCHISE_MAP[targetInn.battingTeam].name} Batting — {targetInn.totalRuns}/
              {targetInn.wickets} ({formatOversDisplay(targetInn.legalBalls)} ov)
            </caption>
            <thead className="bg-slate-800/80 text-slate-300">
              <tr>
                <th scope="col" className="px-3 py-2">Batter</th>
                <th scope="col" className="px-3 py-2">Dismissal</th>
                <th scope="col" className="px-3 py-2 text-right">R</th>
                <th scope="col" className="px-3 py-2 text-right">B</th>
                <th scope="col" className="px-3 py-2 text-right">4s</th>
                <th scope="col" className="px-3 py-2 text-right">6s</th>
                <th scope="col" className="px-3 py-2 text-right">SR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {batList.map((b) => (
                <tr key={b.playerId}>
                  <th scope="row" className="px-3 py-2 font-semibold text-white">
                    {b.name}
                    {targetInn.strikerId === b.playerId && !targetInn.isCompleted && '*'}
                  </th>
                  <td className="px-3 py-2 text-slate-400">
                    {b.balls === 0 && !b.isOut ? 'did not bat' : b.dismissalText}
                  </td>
                  <td className="px-3 py-2 text-right font-mono-num font-bold text-white">
                    {b.runs}
                  </td>
                  <td className="px-3 py-2 text-right font-mono-num text-slate-300">{b.balls}</td>
                  <td className="px-3 py-2 text-right font-mono-num text-slate-300">{b.fours}</td>
                  <td className="px-3 py-2 text-right font-mono-num text-slate-300">{b.sixes}</td>
                  <td className="px-3 py-2 text-right font-mono-num text-sky-300">
                    {b.strikeRate.toFixed(1)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="text-xs text-slate-400">
          Extras: {targetInn.extras.total} (wd {targetInn.extras.wides}, nb{' '}
          {targetInn.extras.noBalls}, b {targetInn.extras.byes}, lb {targetInn.extras.legByes})
        </div>

        <div className="table-wrapper rounded-xl border border-slate-800">
          <table className="w-full text-left text-xs">
            <caption className="bg-slate-900/90 px-4 py-2.5 text-left font-display text-sm font-bold text-sky-300">
              {FRANCHISE_MAP[targetInn.bowlingTeam].name} Bowling
            </caption>
            <thead className="bg-slate-800/80 text-slate-300">
              <tr>
                <th scope="col" className="px-3 py-2">Bowler</th>
                <th scope="col" className="px-3 py-2 text-right">O</th>
                <th scope="col" className="px-3 py-2 text-right">M</th>
                <th scope="col" className="px-3 py-2 text-right">R</th>
                <th scope="col" className="px-3 py-2 text-right">W</th>
                <th scope="col" className="px-3 py-2 text-right">Econ</th>
                <th scope="col" className="px-3 py-2 text-right">Dots</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {bowlList.map((bw) => (
                <tr key={bw.playerId}>
                  <th scope="row" className="px-3 py-2 font-semibold text-white">
                    {bw.name}
                  </th>
                  <td className="px-3 py-2 text-right font-mono-num">{bw.oversDisplay}</td>
                  <td className="px-3 py-2 text-right font-mono-num">{bw.maidens}</td>
                  <td className="px-3 py-2 text-right font-mono-num">{bw.runsConceded}</td>
                  <td className="px-3 py-2 text-right font-mono-num font-bold text-amber-300">
                    {bw.wickets}
                  </td>
                  <td className="px-3 py-2 text-right font-mono-num text-sky-300">
                    {bw.economy.toFixed(2)}
                  </td>
                  <td className="px-3 py-2 text-right font-mono-num text-slate-400">{bw.dots}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  // Group over summaries
  const overSummaries: Array<{ overNum: number; runs: number; wickets: number; balls: string[] }> = [];
  for (const b of inn.allBalls) {
    let grp = overSummaries.find((g) => g.overNum === b.over);
    if (!grp) {
      grp = { overNum: b.over, runs: 0, wickets: 0, balls: [] };
      overSummaries.push(grp);
    }
    grp.runs += b.totalRunsOnBall;
    if (b.isWicket) grp.wickets += 1;
    const tag = b.isWicket
      ? 'W'
      : b.outcome === 'wide'
      ? 'Wd'
      : b.outcome === 'noball'
      ? `${b.runsOffBat}Nb`
      : b.outcome === 'bye'
      ? 'B1'
      : b.outcome === 'legbye'
      ? 'Lb1'
      : String(b.runsOffBat);
    grp.balls.push(tag);
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-5">
      {/* Top Broadcast Navigation + Match Conditions */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToTournament}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Tournament
        </button>

        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
          <span className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 font-semibold text-amber-300">
            {match.roundLabel}
          </span>
          <span className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1">
            {venue.name}
          </span>
          <span className="rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1 capitalize">
            Pitch: {match.conditions.pitchType} • {match.conditions.isNightMatch ? 'Night' : 'Day'}
            {match.conditions.hasDew ? ' • Dew' : ''}
          </span>
          {match.conditions.impactPlayerEnabled && (
            <span className="rounded-lg border border-sky-500/30 bg-sky-500/15 px-2.5 py-1 font-semibold text-sky-300">
              Impact Player Active
            </span>
          )}
          {match.mode === 'sprint5' && (
            <span className="rounded-lg border border-amber-500/30 bg-amber-500/15 px-2.5 py-1 font-semibold text-amber-300">
              Sprint 5: 5 Overs • Max 2 Ov/Bowler • 4 Wkts All Out
            </span>
          )}
        </div>
      </div>

      {/* TV SCOREBOARD BANNER */}
      <section
        aria-label="Live Television Scoreboard"
        className="broadcast-card overflow-hidden rounded-2xl"
      >
        <div
          className="grid gap-4 p-5 sm:grid-cols-[1fr_auto_1fr] sm:items-center"
          style={{
            background: `linear-gradient(90deg, ${
              FRANCHISE_MAP[inn.battingTeam].primaryColor
            }35, #0f172a 48%, ${FRANCHISE_MAP[inn.bowlingTeam].primaryColor}35)`,
          }}
        >
          {/* Batting Team Score */}
          <div className="flex items-center gap-4">
            <TeamBadge franchise={inn.battingTeam} size="lg" />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-extrabold text-white sm:text-3xl">
                  {FRANCHISE_MAP[inn.battingTeam].code}
                </h1>
                <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                  Batting • Inn {inn.inningsNumber}
                </span>
              </div>
              <div className="mt-0.5 flex items-baseline gap-3">
                <span className="font-mono-num text-4xl font-extrabold text-white sm:text-5xl">
                  {inn.totalRuns}/{inn.wickets}
                </span>
                <span className="font-mono-num text-lg font-semibold text-sky-300">
                  ({formatOversDisplay(inn.legalBalls)} / {rules.matchOvers})
                </span>
              </div>
            </div>
          </div>

          {/* Center Match Status & Win Probability */}
          <div className="text-center">
            {match.status === 'completed' ? (
              <div className="rounded-xl border border-amber-400/50 bg-amber-500/15 px-4 py-2">
                <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                  Result
                </div>
                <div className="font-display text-xl font-extrabold text-white">
                  {match.resultSummary}
                </div>
                {match.superOver?.rounds.map((round, index) => <div key={index} className="mt-1 text-xs text-slate-300">
                  Super Over {index + 1} · {round.first.team} {round.first.runs}/{round.first.wickets} · {round.second.team} {round.second.runs}/{round.second.wickets}
                </div>)}
                {match.playerOfTheMatchId && (
                  <div className="text-[11px] text-sky-300">
                    POTM: {playerMap.get(match.playerOfTheMatchId)?.name}
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-1.5">
                <div className="text-xs text-slate-300">
                  {match.tossWinner} won toss &amp; chose to {match.tossDecision}
                </div>
                <div className="flex justify-center gap-4 font-mono-num text-xs">
                  <span>
                    CRR: <strong className="text-white">{crr}</strong>
                  </span>
                  {inn.inningsNumber === 2 && (
                    <>
                      <span>
                        Target: <strong className="text-amber-300">{inn.target}</strong>
                      </span>
                      <span>
                        RRR: <strong className="text-rose-300">{rrr}</strong>
                      </span>
                    </>
                  )}
                </div>
                {/* Win Probability Bar */}
                <div className="mx-auto w-56">
                  <div className="flex justify-between text-[10px] font-bold">
                    <span className="text-sky-300">
                      {inn.battingTeam} {batWinProb}%
                    </span>
                    <span className="text-amber-300">
                      {100 - batWinProb}% {inn.bowlingTeam}
                    </span>
                  </div>
                  <div className="mt-1 flex h-2 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="bg-sky-400 transition-all duration-300"
                      style={{ width: `${batWinProb}%` }}
                    />
                    <div
                      className="bg-amber-400 transition-all duration-300"
                      style={{ width: `${100 - batWinProb}%` }}
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Bowling Team / 1st Innings Summary */}
          <div className="flex items-center justify-end gap-4 text-right">
            <div>
              <div className="text-sm font-bold text-slate-200">
                {FRANCHISE_MAP[inn.bowlingTeam].name}
              </div>
              {inn.inningsNumber === 2 ? (
                <div className="font-mono-num text-sm text-slate-300">
                  1st Inn: {match.innings1.totalRuns}/{match.innings1.wickets} (
                  {formatOversDisplay(match.innings1.legalBalls)})
                </div>
              ) : (
                <div className="text-xs text-slate-400">Bowling • 1st Innings</div>
              )}
              {inn.inningsNumber === 2 && match.status === 'in_progress' && (
                <div className="mt-0.5 text-xs font-semibold text-amber-300">
                  Need {runsNeeded} runs in {ballsLeft} balls
                </div>
              )}
            </div>
            <TeamBadge franchise={inn.bowlingTeam} size="lg" />
          </div>
        </div>

        {/* Simulation Controls Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-slate-950/90 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={match.status === 'completed'}
              onClick={() => setSpeed(speed === '1x' ? 'paused' : '1x')}
              className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                speed === '1x'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-800 text-slate-200 hover:bg-slate-700 disabled:opacity-40'
              }`}
            >
              {speed === '1x' ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              Watch Live
            </button>
            {(['2x', '5x', '10x'] as const).map((sp) => (
              <button
                key={sp}
                type="button"
                disabled={match.status === 'completed'}
                onClick={() => setSpeed(speed === sp ? 'paused' : sp)}
                className={`rounded-lg px-2.5 py-1.5 font-mono-num text-xs font-bold transition ${
                  speed === sp
                    ? 'bg-sky-500 text-slate-950'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700 disabled:opacity-40'
                }`}
              >
                {sp}
              </button>
            ))}
            <button
              type="button"
              disabled={match.status === 'completed'}
              onClick={handleStepBall}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
            >
              <StepForward className="h-3.5 w-3.5" aria-hidden="true" />
              Next Ball
            </button>
            <button
              type="button"
              disabled={match.status === 'completed'}
              onClick={handleStepOver}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
            >
              <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
              Next Over
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={match.status === 'completed'}
              onClick={handleSimInnings}
              className="rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-bold text-sky-300 hover:bg-sky-500/25 disabled:opacity-40"
            >
              Simulate Innings
            </button>
            <button
              type="button"
              disabled={match.status === 'completed'}
              onClick={handleSimMatch}
              className="inline-flex items-center gap-1 rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-40"
            >
              <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
              Simulate Match
            </button>
          </div>
        </div>
      </section>

      {/* Tabs: Live Broadcast vs Scorecards */}
      <div className="mt-4 flex gap-2">
        {[
          { id: 'live' as const, label: 'Live Broadcast & Commentary' },
          { id: 'inn1' as const, label: `1st Innings (${match.innings1.battingTeam})` },
          ...(match.innings2
            ? [{ id: 'inn2' as const, label: `2nd Innings (${match.innings2.battingTeam})` }]
            : []),
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setScorecardTab(t.id)}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
              scorecardTab === t.id
                ? 'bg-amber-500 text-slate-950'
                : 'border border-slate-800 bg-slate-900 text-slate-300 hover:border-slate-600'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {scorecardTab === 'inn1' ? (
        <div className="mt-4">{renderScorecardTable(match.innings1)}</div>
      ) : scorecardTab === 'inn2' && match.innings2 ? (
        <div className="mt-4">{renderScorecardTable(match.innings2)}</div>
      ) : (
        <div className="mt-4 grid gap-4 lg:grid-cols-[1.2fr_1fr]">
          {/* LEFT: Batters, Bowler, Recent Overs, Tactical Controls */}
          <div className="space-y-4">
            {/* Active Crease Strip */}
            <div className="broadcast-card rounded-2xl p-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                    At The Crease
                  </div>
                  <div className="mt-2 space-y-2 text-xs">
                    {[striker, nonStriker].map(
                      (b, idx) =>
                        b && (
                          <div
                            key={b.playerId}
                            className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2"
                          >
                            <div>
                              <span className="font-bold text-white">
                                {b.name} {idx === 0 ? '★' : ''}
                              </span>
                              <div className="text-[10px] text-slate-400">
                                {b.fours}x4 • {b.sixes}x6 • SR {b.strikeRate.toFixed(1)}
                              </div>
                            </div>
                            <div className="font-mono-num text-base font-extrabold text-amber-300">
                              {b.runs} <span className="text-xs text-slate-400">({b.balls})</span>
                            </div>
                          </div>
                        )
                    )}
                    {inn.activePartnership && (
                      <div className="text-[11px] text-slate-400">
                        Current Partnership:{' '}
                        <strong className="font-mono-num text-white">
                          {inn.activePartnership.runs} ({inn.activePartnership.balls})
                        </strong>
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                    Current Bowler
                  </div>
                  {currentBowler ? (
                    <div className="mt-2 rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white">{currentBowler.name}</span>
                        <span className="font-mono-num font-bold text-sky-300">
                          {currentBowler.wickets}/{currentBowler.runsConceded} (
                          {currentBowler.oversDisplay})
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] text-slate-400">
                        Econ {currentBowler.economy.toFixed(2)} • Dots {currentBowler.dots}
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2 rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-xs">
                      <label className="block text-[11px] text-slate-400">
                        Optional: Pick Bowler for Next Over
                        <select
                          value={selectedBowlerId}
                          onChange={(e) => setSelectedBowlerId(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
                        >
                          <option value="">Auto-Select Best Matchup</option>
                          {eligibleBowlers.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name} ({formatOversDisplay(inn.bowlers[b.id]?.oversBalls ?? 0)}/
                              {rules.maxOversPerBowler} ov)
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  )}

                  {inn.freeHitNext && (
                    <div className="mt-2 flex items-center gap-1.5 rounded-lg bg-amber-500/20 px-3 py-1.5 text-xs font-bold text-amber-300 border border-amber-400/40">
                      <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                      FREE HIT ON NEXT BALL!
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Over Summaries */}
            <div className="broadcast-card rounded-2xl p-4">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                Recent Overs
              </h2>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {overSummaries.slice(-8).map((ov) => (
                  <div
                    key={ov.overNum}
                    className="rounded-xl border border-slate-800 bg-slate-900/80 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-3 text-[10px] text-slate-400">
                      <span>Ov {ov.overNum + 1}</span>
                      <span className="font-mono-num font-bold text-amber-300">
                        {ov.runs}R {ov.wickets > 0 ? `• ${ov.wickets}W` : ''}
                      </span>
                    </div>
                    <div className="mt-1 flex gap-1 font-mono-num">
                      {ov.balls.map((tag, i) => (
                        <span
                          key={i}
                          className={`inline-flex h-5 min-w-5 items-center justify-center rounded px-1 text-[10px] font-bold ${
                            tag === 'W'
                              ? 'bg-rose-500 text-white'
                              : tag === '4'
                              ? 'bg-sky-500 text-slate-950'
                              : tag === '6'
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
                {overSummaries.length === 0 && (
                  <p className="text-xs text-slate-500">Click Next Ball or Watch Live to begin.</p>
                )}
              </div>
            </div>

            {/* Impact Player Tactical Substitution */}
            {userCanImpact && (
              <div className="broadcast-card rounded-2xl p-4">
                <h2 className="text-xs font-bold uppercase tracking-wider text-sky-300">
                  Impact Player Substitution ({userFranchise})
                </h2>
                <div className="mt-2 grid gap-2 text-xs sm:grid-cols-3">
                  <select
                    aria-label="Impact Player In"
                    value={impactInId}
                    onChange={(e) => setImpactInId(e.target.value)}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
                  >
                    <option value="">Sub In...</option>
                    {match.impactPools[userFranchise].map((id) => {
                      const p = playerMap.get(id);
                      return (
                        <option key={id} value={id}>
                          {p?.name} {p?.isOverseas ? '(OS)' : '(IND)'}
                        </option>
                      );
                    })}
                  </select>
                  <select
                    aria-label="Player Replaced Out"
                    value={impactOutId}
                    onChange={(e) => setImpactOutId(e.target.value)}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-white"
                  >
                    <option value="">Replace...</option>
                    {match.teamXIs[userFranchise].map((id) => (
                      <option key={id} value={id}>
                        {playerMap.get(id)?.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!impactInId || !impactOutId}
                    onClick={() => {
                      const check = canSubstituteImpactPlayer(
                        match.teamXIs[userFranchise],
                        match.impactPools[userFranchise],
                        impactInId,
                        impactOutId,
                        false,
                        playerMap,
                        match.mode
                      );
                      if (!check.allowed) {
                        setImpactMsg(check.reason ?? 'Illegal Impact substitution.');
                        return;
                      }
                      const res = applyImpactSubstitution(
                        match,
                        userFranchise,
                        impactInId,
                        impactOutId,
                        playerMap
                      );
                      if (res.applied) {
                        onMatchUpdate(res.match);
                        setImpactMsg('Impact Player introduced!');
                      } else {
                        setImpactMsg(res.reason ?? 'Could not apply Impact Player.');
                      }
                    }}
                    className="rounded-lg bg-sky-500 px-3 py-1.5 font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-40"
                  >
                    Activate Impact Sub
                  </button>
                </div>
                {impactMsg && <p className="mt-1.5 text-[11px] text-amber-300">{impactMsg}</p>}
              </div>
            )}

            {/* Wicket Timeline */}
            {inn.fallOfWickets.length > 0 && (
              <div className="broadcast-card rounded-2xl p-4">
                <h2 className="text-xs font-bold uppercase tracking-wider text-rose-300">
                  Wicket Timeline
                </h2>
                <div className="mt-2 flex flex-wrap gap-2 text-xs">
                  {inn.fallOfWickets.map((fow) => (
                    <span
                      key={fow.wicketNumber}
                      className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-slate-200"
                    >
                      <strong className="font-mono-num text-rose-300">
                        {fow.wicketNumber}-{fow.score}
                      </strong>{' '}
                      ({fow.batterName}, {fow.oversDisplay} ov)
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* RIGHT: Ball-by-Ball Commentary Feed */}
          <aside className="broadcast-card rounded-2xl p-4">
            <h2 className="text-xs font-bold uppercase tracking-wider text-amber-300">
              Ball-by-Ball Commentary
            </h2>
            <div className="mt-3 max-h-[540px] space-y-2 overflow-y-auto pr-1">
              {inn.allBalls.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-500">
                  Commentary will appear here as deliveries are bowled.
                </p>
              ) : (
                [...inn.allBalls]
                  .reverse()
                  .slice(0, 60)
                  .map((ball) => (
                    <div
                      key={ball.id}
                      className={`rounded-xl border px-3 py-2.5 text-xs ${
                        ball.isWicket
                          ? 'border-rose-500/50 bg-rose-500/10'
                          : ball.outcome === 'six'
                          ? 'border-amber-400/50 bg-amber-500/10'
                          : ball.outcome === 'four'
                          ? 'border-sky-400/50 bg-sky-500/10'
                          : 'border-slate-800/80 bg-slate-900/70'
                      }`}
                    >
                      <div className="flex items-center justify-between font-mono-num text-[11px] font-bold">
                        <span className="text-slate-300">
                          Ov {ball.oversDisplayAfter} • {ball.scoreAfter}/{ball.wicketsAfter}
                        </span>
                        <span
                          className={
                            ball.isWicket
                              ? 'text-rose-400'
                              : ball.outcome === 'six'
                              ? 'text-amber-300'
                              : ball.outcome === 'four'
                              ? 'text-sky-300'
                              : 'text-slate-400'
                          }
                        >
                          {ball.outcome.toUpperCase()}
                        </span>
                      </div>
                      <p className="mt-1 leading-relaxed text-slate-200">{ball.commentary}</p>
                    </div>
                  ))
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
