import { AUCTION_MODE_RULES, FRANCHISES, FRANCHISE_MAP } from './constants.js';
import { createMatchState, simulateFullMatch } from './matchEngine.js';
import { findVenueById } from './playerDb.js';
import { SeededRNG } from './rng.js';
import type {
  AuctionMode,
  FranchiseCode,
  InningsState,
  MatchState,
  Player,
  PointsTableRow,
  SquadLineup,
  TournamentFixture,
  TournamentPlayerStats,
  TournamentState,
  Venue,
} from './types.js';

/**
 * Generates balanced round-robin league fixtures:
 * - For Mega & Legends: 70 league matches (14 matches per team: 7 home, 7 away)
 *   using Circle Method 9-round full cycle (45 matches) + 5-round partial return cycle (25 matches) = 70 matches!
 * - For Sprint 5: 25 league matches (5 matches per team: 2-3 home/away) for a fast mini tournament!
 */
export function generateLeagueFixtures(
  mode: AuctionMode,
  seed: number,
  franchises: readonly FranchiseCode[] = FRANCHISES.map(f => f.code)
): Omit<TournamentFixture, 'status'>[] {
  const rng = new SeededRNG(seed);
  const codes = rng.shuffle([...new Set(franchises)]);
  if (codes.length < 2) return [];
  const arr: (FranchiseCode | null)[] = [...codes];
  if (arr.length % 2) arr.push(null);
  const n = arr.length;

  // Standard circle method produces 9 distinct rounds of 5 matches each (45 matches)
  const rounds: Array<Array<[FranchiseCode, FranchiseCode]>> = [];
  for (let r = 0; r < n - 1; r++) {
    const pairs: Array<[FranchiseCode, FranchiseCode]> = [];
    for (let i = 0; i < n / 2; i++) {
      const t1 = arr[i];
      const t2 = arr[n - 1 - i];
      if (t1 && t2) pairs.push((r + i) % 2 === 0 ? [t1, t2] : [t2, t1]);
    }
    rounds.push(pairs);
    // Rotate keeping arr[0] fixed
    const last = arr.pop()!;
    arr.splice(1, 0, last);
  }

  // Build selected rounds:
  // Mega/Legends: 9 rounds (45 matches) + 5 reversed rounds (25 matches) = 14 rounds = 70 matches!
  // Sprint 5: 5 rounds (25 matches) -> 5 matches per team
  const reverse = (pairs: Array<[FranchiseCode, FranchiseCode]>) =>
    pairs.map(([h, a]): [FranchiseCode, FranchiseCode] => [a, h]);
  // Odd leagues need a complete rotation so each team receives the same number of games.
  const selectedRounds = codes.length % 2
    ? (mode === 'sprint5' ? rounds : [...rounds, ...rounds.map(reverse)])
    : mode === 'sprint5'
      ? rounds.slice(0, 5)
      : [...rounds, ...rounds.slice(0, 5).map(reverse)];

  const fixtures: Omit<TournamentFixture, 'status'>[] = [];
  let matchNumber = 1;
  selectedRounds.forEach((pairs, roundIdx) => {
    pairs.forEach(([homeTeam, awayTeam], idxInRound) => {
      fixtures.push({
        id: `m_${matchNumber}`,
        matchNumber,
        stage: 'league',
        round: roundIdx + 1,
        homeTeam,
        awayTeam,
        venueId: FRANCHISE_MAP[homeTeam].homeVenueId,
        isNightMatch: idxInRound % 3 !== 0, // realistic mix of day/night IPL games
      });
      matchNumber++;
    });
  });

  return fixtures;
}

export function createInitialPointsTable(franchises: readonly FranchiseCode[] = FRANCHISES.map(f => f.code)): PointsTableRow[] {
  return franchises.map((code) => ({
    franchise: code,
    played: 0,
    won: 0,
    lost: 0,
    tied: 0,
    points: 0,
    runsScored: 0,
    oversFacedBalls: 0,
    runsConceded: 0,
    oversBowledBalls: 0,
    nrr: 0,
    form: [],
  }));
}

export function calculateNRR(
  runsScored: number,
  oversFacedBalls: number,
  runsConceded: number,
  oversBowledBalls: number
): number {
  const rf = oversFacedBalls > 0 ? runsScored / (oversFacedBalls / 6) : 0;
  const ra = oversBowledBalls > 0 ? runsConceded / (oversBowledBalls / 6) : 0;
  return Number((rf - ra).toFixed(3));
}

export function sortPointsTable(rows: readonly PointsTableRow[]): PointsTableRow[] {
  return [...rows].sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.won !== a.won) return b.won - a.won;
    if (b.nrr !== a.nrr) return b.nrr - a.nrr;
    return b.runsScored - a.runsScored;
  });
}

export function createTournamentState(params: {
  id: string;
  mode: AuctionMode;
  seasonYear?: 2023 | 2024 | 2025;
  seed: number;
  franchises?: readonly FranchiseCode[];
}): TournamentState {
  const franchises = [...new Set(params.franchises ?? FRANCHISES.map(f => f.code))];
  if (franchises.length < 4) throw new Error('At least four teams are needed for IPL playoffs.');
  const league = generateLeagueFixtures(params.mode, params.seed, franchises).map((f) => ({
    ...f,
    status: 'pending' as const,
  }));

  const playoffStart = league.length + 1;
  const playoffs: TournamentFixture[] = [
    {
      id: `m_${playoffStart}`,
      matchNumber: playoffStart,
      stage: 'qualifier1',
      round: 99,
      homeTeam: null,
      awayTeam: null,
      venueId: 'wankhede',
      isNightMatch: true,
      status: 'pending',
    },
    {
      id: `m_${playoffStart + 1}`,
      matchNumber: playoffStart + 1,
      stage: 'eliminator',
      round: 99,
      homeTeam: null,
      awayTeam: null,
      venueId: 'chepauk',
      isNightMatch: true,
      status: 'pending',
    },
    {
      id: `m_${playoffStart + 2}`,
      matchNumber: playoffStart + 2,
      stage: 'qualifier2',
      round: 100,
      homeTeam: null,
      awayTeam: null,
      venueId: 'narendra_modi',
      isNightMatch: true,
      status: 'pending',
    },
    {
      id: `m_${playoffStart + 3}`,
      matchNumber: playoffStart + 3,
      stage: 'final',
      round: 101,
      homeTeam: null,
      awayTeam: null,
      venueId: 'narendra_modi',
      isNightMatch: true,
      status: 'pending',
    },
  ];

  return {
    id: params.id,
    mode: params.mode,
    seasonYear: params.seasonYear ?? 2025,
    fixtures: [...league, ...playoffs],
    pointsTable: createInitialPointsTable(franchises),
    playerStats: {},
    bestPartnership: null,
    champion: null,
    runnerUp: null,
    seed: params.seed,
  };
}

/**
 * Official cricket NRR rule: if a team is bowled all out before its max overs,
 * overs faced for NRR calculation is the full innings quota (maxOvers * 6).
 */
export function getNRREffectiveBalls(inn: InningsState): number {
  if (inn.wickets >= inn.maxWickets) {
    return inn.maxOvers * 6;
  }
  return inn.legalBalls;
}

function accumulatePlayerStatsFromInnings(
  stats: Record<string, TournamentPlayerStats>,
  inn: InningsState,
  playerMap: ReadonlyMap<string, Player>
): void {
  const ensure = (pid: string, franchise: FranchiseCode): TournamentPlayerStats => {
    if (!stats[pid]) {
      stats[pid] = {
        playerId: pid,
        name: playerMap.get(pid)?.name ?? pid,
        franchise,
        matches: 0,
        runs: 0,
        ballsFaced: 0,
        fours: 0,
        sixes: 0,
        fifties: 0,
        hundreds: 0,
        highestScore: 0,
        highestScoreNotOut: false,
        wickets: 0,
        ballsBowled: 0,
        runsConceded: 0,
        bestBowlingWickets: 0,
        bestBowlingRuns: 999,
        catchesAndRunOuts: 0,
        mvpPoints: 0,
      };
    }
    return stats[pid];
  };

  for (const b of Object.values(inn.batters)) {
    if (b.balls === 0 && !b.isOut) continue;
    const entry = ensure(b.playerId, inn.battingTeam);
    entry.runs += b.runs;
    entry.ballsFaced += b.balls;
    entry.fours += b.fours;
    entry.sixes += b.sixes;
    if (b.runs >= 100) entry.hundreds += 1;
    else if (b.runs >= 50) entry.fifties += 1;
    if (b.runs > entry.highestScore) {
      entry.highestScore = b.runs;
      entry.highestScoreNotOut = !b.isOut;
    }
    entry.mvpPoints += b.runs + b.fours * 1 + b.sixes * 2.5;
  }

  for (const bw of Object.values(inn.bowlers)) {
    if (bw.oversBalls === 0 && bw.wides === 0 && bw.noBalls === 0) continue;
    const entry = ensure(bw.playerId, inn.bowlingTeam);
    entry.wickets += bw.wickets;
    entry.ballsBowled += bw.oversBalls;
    entry.runsConceded += bw.runsConceded;
    if (
      bw.wickets > entry.bestBowlingWickets ||
      (bw.wickets === entry.bestBowlingWickets && bw.runsConceded < entry.bestBowlingRuns)
    ) {
      entry.bestBowlingWickets = bw.wickets;
      entry.bestBowlingRuns = bw.runsConceded;
    }
    entry.mvpPoints += bw.wickets * 25 + bw.dots * 0.5;
  }

  for (const ball of inn.allBalls) {
    if (ball.isWicket && ball.fielderId) {
      const entry = ensure(ball.fielderId, inn.bowlingTeam);
      entry.catchesAndRunOuts += 1;
      entry.mvpPoints += 8;
    }
  }
}

export function recordCompletedMatchInTournament(
  tournament: TournamentState,
  fixtureId: string,
  completedMatch: MatchState,
  playerMap: ReadonlyMap<string, Player>
): TournamentState {
  if (completedMatch.status !== 'completed') return tournament;

  const targetFixture = tournament.fixtures.find((f) => f.id === fixtureId);
  if (!targetFixture || targetFixture.status === 'completed') return tournament;

  const inn1 = completedMatch.innings1;
  const inn2 = completedMatch.innings2!;

  // Update player tournament stats
  const nextPlayerStats = { ...tournament.playerStats };
  for (const franchise of [completedMatch.homeTeam, completedMatch.awayTeam]) {
    for (const pid of completedMatch.teamXIs[franchise]) {
      if (!nextPlayerStats[pid]) {
        nextPlayerStats[pid] = {
          playerId: pid,
          name: playerMap.get(pid)?.name ?? pid,
          franchise,
          matches: 0,
          runs: 0,
          ballsFaced: 0,
          fours: 0,
          sixes: 0,
          fifties: 0,
          hundreds: 0,
          highestScore: 0,
          highestScoreNotOut: false,
          wickets: 0,
          ballsBowled: 0,
          runsConceded: 0,
          bestBowlingWickets: 0,
          bestBowlingRuns: 999,
          catchesAndRunOuts: 0,
          mvpPoints: 0,
        };
      }
      nextPlayerStats[pid] = {
        ...nextPlayerStats[pid],
        matches: nextPlayerStats[pid].matches + 1,
      };
    }
  }
  accumulatePlayerStatsFromInnings(nextPlayerStats, inn1, playerMap);
  accumulatePlayerStatsFromInnings(nextPlayerStats, inn2, playerMap);

  // Track best partnership
  let bestPartnership = tournament.bestPartnership;
  for (const inn of [inn1, inn2]) {
    for (const p of inn.partnerships) {
      if (!bestPartnership || p.runs > bestPartnership.runs) {
        bestPartnership = {
          runs: p.runs,
          balls: p.balls,
          batter1Name: playerMap.get(p.batter1Id)?.name ?? p.batter1Id,
          batter2Name: playerMap.get(p.batter2Id)?.name ?? p.batter2Id,
          franchise: inn.battingTeam,
        };
      }
    }
  }

  // Update points table ONLY for league stage matches
  let nextTable = [...tournament.pointsTable];
  if (targetFixture.stage === 'league') {
    const t1 = inn1.battingTeam;
    const t2 = inn2.battingTeam;
    const b1 = getNRREffectiveBalls(inn1);
    const b2 = getNRREffectiveBalls(inn2);

    nextTable = nextTable.map((row) => {
      if (row.franchise !== t1 && row.franchise !== t2) return row;
      const isT1 = row.franchise === t1;
      const scored = isT1 ? inn1.totalRuns : inn2.totalRuns;
      const faced = isT1 ? b1 : b2;
      const conceded = isT1 ? inn2.totalRuns : inn1.totalRuns;
      const bowled = isT1 ? b2 : b1;

      const isWin = completedMatch.winner === row.franchise;
      const isTie = completedMatch.winner === 'TIE';
      const isLoss = !isWin && !isTie;

      const newRunsScored = row.runsScored + scored;
      const newOversFaced = row.oversFacedBalls + faced;
      const newRunsConceded = row.runsConceded + conceded;
      const newOversBowled = row.oversBowledBalls + bowled;

      return {
        ...row,
        played: row.played + 1,
        won: row.won + (isWin ? 1 : 0),
        lost: row.lost + (isLoss ? 1 : 0),
        tied: row.tied + (isTie ? 1 : 0),
        points: row.points + (isWin ? 2 : isTie ? 1 : 0),
        runsScored: newRunsScored,
        oversFacedBalls: newOversFaced,
        runsConceded: newRunsConceded,
        oversBowledBalls: newOversBowled,
        nrr: calculateNRR(newRunsScored, newOversFaced, newRunsConceded, newOversBowled),
        form: [...row.form, isWin ? ('W' as const) : isTie ? ('T' as const) : ('L' as const)].slice(-5),
      };
    });
    nextTable = sortPointsTable(nextTable);
  }

  let nextFixtures = tournament.fixtures.map((f) =>
    f.id === fixtureId
      ? {
          ...f,
          status: 'completed' as const,
          matchState: completedMatch,
          resultSummary: completedMatch.resultSummary,
          winner: completedMatch.winner,
        }
      : f
  );

  let champion = tournament.champion;
  let runnerUp = tournament.runnerUp;

  // Populate Playoffs once all league fixtures complete
  const leaguePending = nextFixtures.some(
    (f) => f.stage === 'league' && f.status !== 'completed'
  );
  if (!leaguePending) {
    const q1 = nextFixtures.find((f) => f.stage === 'qualifier1')!;
    const q2 = nextFixtures.find((f) => f.stage === 'qualifier2')!;
    const fin = nextFixtures.find((f) => f.stage === 'final')!;

    if (!q1.homeTeam && nextTable.length >= 4) {
      nextFixtures = nextFixtures.map((f) => {
        if (f.stage === 'qualifier1') {
          return { ...f, homeTeam: nextTable[0].franchise, awayTeam: nextTable[1].franchise };
        }
        if (f.stage === 'eliminator') {
          return { ...f, homeTeam: nextTable[2].franchise, awayTeam: nextTable[3].franchise };
        }
        return f;
      });
    }

    const updatedQ1 = nextFixtures.find((f) => f.stage === 'qualifier1')!;
    const updatedElim = nextFixtures.find((f) => f.stage === 'eliminator')!;

    // Populate Qualifier 2 once Q1 & Eliminator finish
    if (
      updatedQ1.status === 'completed' &&
      updatedElim.status === 'completed' &&
      (!q2.homeTeam || !q2.awayTeam)
    ) {
      const q1Winner =
        updatedQ1.winner === 'TIE' ? updatedQ1.homeTeam! : updatedQ1.winner!;
      const q1Loser =
        q1Winner === updatedQ1.homeTeam ? updatedQ1.awayTeam! : updatedQ1.homeTeam!;
      const elimWinner =
        updatedElim.winner === 'TIE' ? updatedElim.homeTeam! : updatedElim.winner!;

      nextFixtures = nextFixtures.map((f) =>
        f.stage === 'qualifier2'
          ? { ...f, homeTeam: q1Loser, awayTeam: elimWinner }
          : f
      );
    }

    // Populate Final once Q1 & Q2 finish
    const updatedQ2 = nextFixtures.find((f) => f.stage === 'qualifier2')!;
    if (
      updatedQ1.status === 'completed' &&
      updatedQ2.status === 'completed' &&
      (!fin.homeTeam || !fin.awayTeam)
    ) {
      const q1Winner =
        updatedQ1.winner === 'TIE' ? updatedQ1.homeTeam! : updatedQ1.winner!;
      const q2Winner =
        updatedQ2.winner === 'TIE' ? updatedQ2.homeTeam! : updatedQ2.winner!;
      nextFixtures = nextFixtures.map((f) =>
        f.stage === 'final' ? { ...f, homeTeam: q1Winner, awayTeam: q2Winner } : f
      );
    }

    const updatedFin = nextFixtures.find((f) => f.stage === 'final')!;
    if (updatedFin.status === 'completed' && updatedFin.homeTeam && updatedFin.awayTeam) {
      champion =
        updatedFin.winner === 'TIE' ? updatedFin.homeTeam : updatedFin.winner!;
      runnerUp =
        champion === updatedFin.homeTeam ? updatedFin.awayTeam : updatedFin.homeTeam;
    }
  }

  return {
    ...tournament,
    fixtures: nextFixtures,
    pointsTable: nextTable,
    playerStats: nextPlayerStats,
    bestPartnership,
    champion,
    runnerUp,
  };
}

export function simulateSingleFixture(
  tournament: TournamentState,
  fixtureId: string,
  lineups: Record<FranchiseCode, SquadLineup>,
  venues: readonly Venue[],
  playerMap: ReadonlyMap<string, Player>
): TournamentState {
  const fixture = tournament.fixtures.find((f) => f.id === fixtureId);
  if (!fixture || fixture.status === 'completed' || !fixture.homeTeam || !fixture.awayTeam) {
    return tournament;
  }

  const venue = findVenueById(venues, fixture.venueId);
  const matchSeed = tournament.seed ^ (fixture.matchNumber * 7919);
  const stageLabel =
    fixture.stage === 'league'
      ? `Match ${fixture.matchNumber}`
      : fixture.stage === 'qualifier1'
      ? 'Qualifier 1'
      : fixture.stage === 'eliminator'
      ? 'Eliminator'
      : fixture.stage === 'qualifier2'
      ? 'Qualifier 2'
      : 'Grand Final';

  const initialMatch = createMatchState({
    id: fixture.id,
    mode: tournament.mode,
    roundLabel: stageLabel,
    homeTeam: fixture.homeTeam,
    awayTeam: fixture.awayTeam,
    venue,
    isNightMatch: fixture.isNightMatch,
    seasonRuleYear: tournament.seasonYear,
    lineups,
    playerMap,
    seed: matchSeed,
  });

  const finishedMatch = simulateFullMatch(initialMatch, venue, playerMap);
  return recordCompletedMatchInTournament(tournament, fixtureId, finishedMatch, playerMap);
}

export function simulateNextRound(
  tournament: TournamentState,
  lineups: Record<FranchiseCode, SquadLineup>,
  venues: readonly Venue[],
  playerMap: ReadonlyMap<string, Player>
): TournamentState {
  const nextPending = tournament.fixtures.find(
    (f) => f.status !== 'completed' && f.homeTeam && f.awayTeam
  );
  if (!nextPending) return tournament;

  const targetRound = nextPending.round;
  let state = tournament;
  const roundFixtures = state.fixtures.filter(
    (f) => f.round === targetRound && f.status !== 'completed' && f.homeTeam && f.awayTeam
  );
  for (const fx of roundFixtures) {
    state = simulateSingleFixture(state, fx.id, lineups, venues, playerMap);
  }
  return state;
}

/** Finish only the league stage, leaving the qualified playoff bracket for the player. */
export function simulateLeagueStage(
  tournament: TournamentState,
  lineups: Record<FranchiseCode, SquadLineup>,
  venues: readonly Venue[],
  playerMap: ReadonlyMap<string, Player>
): TournamentState {
  let state = tournament;
  for (const fixture of tournament.fixtures.filter(f => f.stage === 'league' && f.status !== 'completed')) {
    state = simulateSingleFixture(state, fixture.id, lineups, venues, playerMap);
  }
  return state;
}

export function simulateEntireTournament(
  tournament: TournamentState,
  lineups: Record<FranchiseCode, SquadLineup>,
  venues: readonly Venue[],
  playerMap: ReadonlyMap<string, Player>
): TournamentState {
  let state = tournament;
  let guard = 0;
  while (!state.champion && guard < 100) {
    guard++;
    const nextFx = state.fixtures.find(
      (f) => f.status !== 'completed' && f.homeTeam && f.awayTeam
    );
    if (!nextFx) break;
    state = simulateSingleFixture(state, nextFx.id, lineups, venues, playerMap);
  }
  return state;
}

export interface TournamentAwards {
  orangeCap: TournamentPlayerStats | null;
  purpleCap: TournamentPlayerStats | null;
  mvp: TournamentPlayerStats | null;
  highestScore: TournamentPlayerStats | null;
  bestBowling: TournamentPlayerStats | null;
  mostSixes: TournamentPlayerStats | null;
}

export function computeTournamentAwards(tournament: TournamentState): TournamentAwards {
  const all = Object.values(tournament.playerStats);
  if (all.length === 0) {
    return {
      orangeCap: null,
      purpleCap: null,
      mvp: null,
      highestScore: null,
      bestBowling: null,
      mostSixes: null,
    };
  }

  const orangeCap = [...all].sort((a, b) => b.runs - a.runs || a.ballsFaced - b.ballsFaced)[0];
  const purpleCap = [...all].sort(
    (a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded
  )[0];
  const mvp = [...all].sort((a, b) => b.mvpPoints - a.mvpPoints)[0];
  const highestScore = [...all].sort((a, b) => b.highestScore - a.highestScore)[0];
  const bestBowling = [...all].sort(
    (a, b) =>
      b.bestBowlingWickets - a.bestBowlingWickets || a.bestBowlingRuns - b.bestBowlingRuns
  )[0];
  const mostSixes = [...all].sort((a, b) => b.sixes - a.sixes || b.runs - a.runs)[0];

  return {
    orangeCap: orangeCap.runs > 0 ? orangeCap : null,
    purpleCap: purpleCap.wickets > 0 ? purpleCap : null,
    mvp: mvp.mvpPoints > 0 ? mvp : null,
    highestScore: highestScore.highestScore > 0 ? highestScore : null,
    bestBowling: bestBowling.bestBowlingWickets > 0 ? bestBowling : null,
    mostSixes: mostSixes.sixes > 0 ? mostSixes : null,
  };
}

export function getTournamentFormatSummary(mode: AuctionMode): string {
  const rules = AUCTION_MODE_RULES[mode];
  return mode === 'sprint5'
    ? `${rules.label}: 25 League Matches (5/team) + 4-Match IPL Playoffs • ${rules.matchOvers}-Over Format`
    : `${rules.label}: 70 League Matches (14/team) + 4-Match IPL Playoffs • ${rules.matchOvers}-Over Format`;
}
