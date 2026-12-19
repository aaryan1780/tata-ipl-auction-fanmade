import { AUCTION_MODE_RULES, FRANCHISE_MAP } from './constants.js';
import { SeededRNG } from './rng.js';
import { canSubstituteImpactPlayer, isViableBowler } from './squadValidator.js';
import type {
  AuctionMode,
  BallEvent,
  BatterInningsScorecard,
  BowlerInningsScorecard,
  DeliveryOutcomeType,
  DismissalType,
  FranchiseCode,
  InningsState,
  MatchConditions,
  MatchState,
  Player,
  SquadLineup,
  Venue,
} from './types.js';

export function formatOversDisplay(legalBalls: number): string {
  const overs = Math.floor(legalBalls / 6);
  const balls = legalBalls % 6;
  return `${overs}.${balls}`;
}

function createBatterScorecard(player: Player): BatterInningsScorecard {
  return {
    playerId: player.id,
    name: player.name,
    runs: 0,
    balls: 0,
    fours: 0,
    sixes: 0,
    strikeRate: 0,
    isOut: false,
    dismissalText: 'not out',
    ballsSettled: 0,
    confidence: 1.0,
  };
}

function createBowlerScorecard(player: Player): BowlerInningsScorecard {
  return {
    playerId: player.id,
    name: player.name,
    oversBalls: 0,
    oversDisplay: '0.0',
    maidens: 0,
    runsConceded: 0,
    wickets: 0,
    economy: 0,
    dots: 0,
    wides: 0,
    noBalls: 0,
  };
}

function createInningsState(
  inningsNumber: 1 | 2,
  battingTeam: FranchiseCode,
  bowlingTeam: FranchiseCode,
  battingOrder: string[],
  mode: AuctionMode,
  target: number | null,
  playerMap: ReadonlyMap<string, Player>
): InningsState {
  const rules = AUCTION_MODE_RULES[mode];
  const opener1 = battingOrder[0] ?? null;
  const opener2 = battingOrder[1] ?? null;
  const batters: Record<string, BatterInningsScorecard> = {};

  for (const pid of battingOrder) {
    const p = playerMap.get(pid);
    if (p) batters[pid] = createBatterScorecard(p);
  }

  return {
    inningsNumber,
    battingTeam,
    bowlingTeam,
    totalRuns: 0,
    wickets: 0,
    legalBalls: 0,
    maxOvers: rules.matchOvers,
    maxOversPerBowler: rules.maxOversPerBowler,
    maxWickets: Math.min(rules.maxWickets, Math.max(1, battingOrder.length - 1)),
    target,
    extras: { wides: 0, noBalls: 0, byes: 0, legByes: 0, total: 0 },
    battingOrder: [...battingOrder],
    strikerId: opener1,
    nonStrikerId: opener2,
    nextBatterIndex: 2,
    currentBowlerId: null,
    lastBowlerId: null,
    batters,
    bowlers: {},
    currentOverBalls: [],
    currentOverRunsConceded: 0,
    allBalls: [],
    partnerships: [],
    activePartnership:
      opener1 && opener2
        ? {
            batter1Id: opener1,
            batter2Id: opener2,
            runs: 0,
            balls: 0,
            wicketNumber: 1,
          }
        : null,
    fallOfWickets: [],
    freeHitNext: false,
    impactSubUsed: false,
    impactSubOutId: null,
    impactSubInId: null,
    isCompleted: false,
  };
}

export function deriveMatchConditions(
  _homeTeam: FranchiseCode,
  venue: Venue,
  isNightMatch: boolean,
  seasonRuleYear: 2023 | 2024 | 2025,
  mode: AuctionMode,
  rng: SeededRNG
): MatchConditions {
  const hasDew = isNightMatch && rng.next() < venue.dewProbability;
  let pitchType: MatchConditions['pitchType'] = 'balanced';
  if (venue.spinAssistance >= 1.15) pitchType = 'spin';
  else if (venue.battingFriendly >= 1.15) pitchType = 'batting';
  else if (venue.paceAssistance >= 1.07) pitchType = 'pace';

  const weatherRoll = rng.next();
  const weather: MatchConditions['weather'] =
    weatherRoll < 0.72 ? 'clear' : weatherRoll < 0.9 ? 'humid' : 'overcast';

  return {
    venueId: venue.id,
    isNightMatch,
    hasDew,
    pitchType,
    weather,
    seasonRuleYear,
    impactPlayerEnabled: AUCTION_MODE_RULES[mode].impactPlayerAllowed && seasonRuleYear >= 2023,
  };
}

export function createMatchState(params: {
  id: string;
  mode: AuctionMode;
  roundLabel: string;
  homeTeam: FranchiseCode;
  awayTeam: FranchiseCode;
  venue: Venue;
  isNightMatch?: boolean;
  seasonRuleYear?: 2023 | 2024 | 2025;
  lineups: Record<FranchiseCode, SquadLineup>;
  playerMap: ReadonlyMap<string, Player>;
  seed: number;
}): MatchState {
  const rng = new SeededRNG(params.seed);
  const seasonYear = params.seasonRuleYear ?? 2025;
  const isNight = params.isNightMatch ?? true;
  const conditions = deriveMatchConditions(
    params.homeTeam,
    params.venue,
    isNight,
    seasonYear,
    params.mode,
    rng
  );

  const tossWinner = rng.next() < 0.5 ? params.homeTeam : params.awayTeam;
  // The captain's batting or bowling experience influences the toss choice.
  // Fall back to the vice-captain when the captain is unavailable.
  const tossLineup = params.lineups[tossWinner];
  const leader = params.playerMap.get(tossLineup.captainId ?? '') ??
    params.playerMap.get(tossLineup.viceCaptainId ?? '');
  const leadershipBias = leader
    ? Math.max(-0.08, Math.min(0.08, (leader.derivedRatings.bowling - leader.derivedRatings.batting) / 250))
    : 0;
  const chaseBias = Math.max(0.1, Math.min(0.9,
    (conditions.hasDew ? 0.78 : params.venue.battingFriendly > 1.1 ? 0.65 : 0.45) + leadershipBias));
  const tossDecision: 'bat' | 'bowl' = rng.next() < chaseBias ? 'bowl' : 'bat';

  const battingFirst =
    tossDecision === 'bat'
      ? tossWinner
      : tossWinner === params.homeTeam
      ? params.awayTeam
      : params.homeTeam;
  const bowlingFirst =
    battingFirst === params.homeTeam ? params.awayTeam : params.homeTeam;

  const homeLineup = params.lineups[params.homeTeam];
  const awayLineup = params.lineups[params.awayTeam];

  const teamXIs: Record<FranchiseCode, string[]> = {
    [params.homeTeam]: [...homeLineup.playingXI],
    [params.awayTeam]: [...awayLineup.playingXI],
  } as Record<FranchiseCode, string[]>;

  const impactPools: Record<FranchiseCode, string[]> = {
    [params.homeTeam]: [...homeLineup.impactPool],
    [params.awayTeam]: [...awayLineup.impactPool],
  } as Record<FranchiseCode, string[]>;

  const captainIds: Record<FranchiseCode, string | null> = {
    [params.homeTeam]: homeLineup.captainId,
    [params.awayTeam]: awayLineup.captainId,
  } as Record<FranchiseCode, string | null>;

  const keeperIds: Record<FranchiseCode, string | null> = {
    [params.homeTeam]: homeLineup.wicketkeeperId,
    [params.awayTeam]: awayLineup.wicketkeeperId,
  } as Record<FranchiseCode, string | null>;

  const bowlingPlans: Record<FranchiseCode, string[]> = {
    [params.homeTeam]: [...homeLineup.bowlingOrderPlan],
    [params.awayTeam]: [...awayLineup.bowlingOrderPlan],
  } as Record<FranchiseCode, string[]>;

  const innings1 = createInningsState(
    1,
    battingFirst,
    bowlingFirst,
    teamXIs[battingFirst],
    params.mode,
    null,
    params.playerMap
  );

  return {
    id: params.id,
    mode: params.mode,
    roundLabel: params.roundLabel,
    homeTeam: params.homeTeam,
    awayTeam: params.awayTeam,
    conditions,
    tossWinner,
    tossDecision,
    battingFirst,
    bowlingFirst,
    currentInnings: 1,
    innings1,
    innings2: null,
    status: 'in_progress',
    winner: null,
    resultSummary: '',
    playerOfTheMatchId: null,
    seed: params.seed,
    rngState: rng.getState(),
    teamXIs,
    impactPools,
    captainIds,
    viceCaptainIds: { [params.homeTeam]: homeLineup.viceCaptainId, [params.awayTeam]: awayLineup.viceCaptainId },
    keeperIds,
    bowlingPlans,
  };
}

export function getEligibleBowlers(
  innings: InningsState,
  bowlingXI: readonly string[],
  playerMap: ReadonlyMap<string, Player>
): Player[] {
  const maxBalls = innings.maxOversPerBowler * 6;
  const viable = bowlingXI
    .map((id) => playerMap.get(id))
    .filter((p): p is Player => Boolean(p))
    .filter((p) => {
      if (p.id === innings.lastBowlerId) return false;
      const card = innings.bowlers[p.id];
      if (card && card.oversBalls >= maxBalls) return false;
      return isViableBowler(p);
    });

  if (viable.length > 0) return viable;

  // Fallback: any player in XI not exceeding limit & not consecutive
  const anyEligible = bowlingXI
    .map((id) => playerMap.get(id))
    .filter((p): p is Player => Boolean(p))
    .filter((p) => {
      if (p.id === innings.lastBowlerId) return false;
      const card = innings.bowlers[p.id];
      return !card || card.oversBalls < maxBalls;
    });

  return anyEligible;
}

function selectAutoBowler(
  innings: InningsState,
  match: MatchState,
  venue: Venue,
  playerMap: ReadonlyMap<string, Player>
): Player {
  const bowlingXI = match.teamXIs[innings.bowlingTeam];
  const eligible = getEligibleBowlers(innings, bowlingXI, playerMap);
  const currentOver = Math.floor(innings.legalBalls / 6);

  // Check manager's pre-configured bowling plan first
  const plannedId = match.bowlingPlans[innings.bowlingTeam]?.[currentOver];
  if (plannedId) {
    const foundPlanned = eligible.find((b) => b.id === plannedId);
    if (foundPlanned) return foundPlanned;
  }

  const rules = AUCTION_MODE_RULES[match.mode];
  const phase =
    currentOver < rules.powerplayOvers
      ? 'pp'
      : currentOver >= innings.maxOvers - 4
      ? 'death'
      : 'mid';

  const striker = innings.strikerId ? playerMap.get(innings.strikerId) : null;

  const scored = eligible.map((b) => {
    let score =
      phase === 'pp'
        ? b.derivedRatings.powerplayBowl
        : phase === 'death'
        ? b.derivedRatings.deathBowl
        : b.derivedRatings.middleBowl;

    if (b.bowlingCategory === 'pace') {
      score *= 0.85 + venue.paceAssistance * 0.15;
    } else if (b.bowlingCategory === 'spin') {
      score *= 0.85 + venue.spinAssistance * 0.15;
      if (match.conditions.hasDew && phase === 'death') score *= 0.9;
    }

    if (striker) {
      const matchupRating =
        striker.battingHand === 'Left-hand'
          ? b.derivedRatings.vsLeftHand
          : b.derivedRatings.vsRightHand;
      score += (matchupRating - 75) * 0.25;
    }

    const usedOvers = (innings.bowlers[b.id]?.oversBalls ?? 0) / 6;
    const runsConceded = innings.bowlers[b.id]?.runsConceded ?? 0;
    const wickets = innings.bowlers[b.id]?.wickets ?? 0;
    // Slight preference to save top death bowlers for death overs
    if (phase === 'mid' && b.role === 'Death bowler' && usedOvers >= 2) {
      score -= 8;
    }
    if (usedOvers > 0 && runsConceded / usedOvers > 11.5 && wickets === 0) {
      score -= 6;
    }
    return { bowler: b, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored[0].bowler;
}

export function estimateWinProbability(
  match: MatchState,
  venue: Venue,
  playerMap: ReadonlyMap<string, Player>
): number {
  const inn = match.currentInnings === 1 ? match.innings1 : match.innings2!;
  const maxBalls = inn.maxOvers * 6;
  const ballsLeft = Math.max(0, maxBalls - inn.legalBalls);
  const wicketsLeft = Math.max(0, inn.maxWickets - inn.wickets);

  // Team quality baseline
  const batXI = match.teamXIs[inn.battingTeam]
    .map((id) => playerMap.get(id)?.derivedRatings.overall ?? 75)
    .reduce((a, b) => a + b, 0) / Math.max(1, match.teamXIs[inn.battingTeam].length);
  const bowlXI = match.teamXIs[inn.bowlingTeam]
    .map((id) => playerMap.get(id)?.derivedRatings.overall ?? 75)
    .reduce((a, b) => a + b, 0) / Math.max(1, match.teamXIs[inn.bowlingTeam].length);

  if (inn.inningsNumber === 1) {
    const parScale = inn.maxOvers / 20;
    const expectedPar = venue.averageFirstInningsScore * parScale;
    const projected =
      inn.legalBalls > 6
        ? (inn.totalRuns / inn.legalBalls) * maxBalls * (0.75 + (wicketsLeft / inn.maxWickets) * 0.25)
        : expectedPar;
    const diff = (projected - expectedPar) / Math.max(20, expectedPar * 0.22);
    const skillEdge = (batXI - bowlXI) * 0.03;
    const prob = 1 / (1 + Math.exp(-(diff + skillEdge)));
    return Math.round(Math.max(4, Math.min(96, prob * 100)));
  }

  const target = inn.target ?? 180;
  const runsNeeded = target - inn.totalRuns;
  if (runsNeeded <= 0) return 100;
  if (ballsLeft === 0 || wicketsLeft === 0) return 0;

  const rrr = (runsNeeded / ballsLeft) * 6;
  const parRpo = (venue.averageFirstInningsScore / 20) * (match.conditions.hasDew ? 1.07 : 1.0);
  const wicketFactor = (wicketsLeft / inn.maxWickets) * 1.6 - 0.5;
  const rateGap = (parRpo - rrr) * 0.34;
  const skillEdge = (batXI - bowlXI) * 0.025;
  const prob = 1 / (1 + Math.exp(-(rateGap + wicketFactor + skillEdge)));
  return Math.round(Math.max(2, Math.min(98, prob * 100)));
}

function getAvgFieldingRating(
  teamXI: readonly string[],
  playerMap: ReadonlyMap<string, Player>
): number {
  if (teamXI.length === 0) return 75;
  let total = 0;
  for (const id of teamXI) {
    total += playerMap.get(id)?.derivedRatings.fielding ?? 75;
  }
  return total / teamXI.length;
}

function buildCommentary(
  batter: Player,
  bowler: Player,
  outcome: DeliveryOutcomeType,
  runsOnBat: number,
  dismissalType?: DismissalType,
  fielderName?: string,
  isFreeHit?: boolean
): string {
  switch (outcome) {
    case 'dot':
      return isFreeHit
        ? `${bowler.name} executes a pinpoint yorker on the Free Hit! ${batter.name} digs it out, dot ball.`
        : `${bowler.name} to ${batter.name}, tight line, defended cleanly — no run.`;
    case 'single':
      return `${batter.name} works ${bowler.name} into the gap for a brisk single.`;
    case 'two':
      return `Good running! ${batter.name} clips ${bowler.name} through the infield for a couple.`;
    case 'three':
      return `Superb placement by ${batter.name}! Fielder hauls it in near the rope, 3 runs taken.`;
    case 'four':
      return `FOUR! ${batter.name} punishes ${bowler.name} — crisp timing races to the boundary!`;
    case 'six':
      return `SIX! ${batter.name} launches ${bowler.name} high into the stands! Massive strike!`;
    case 'wide':
      return `Wide called! ${bowler.name} strays down the channel, 1 extra run.`;
    case 'noball':
      return runsOnBat > 0
        ? `NO BALL! ${bowler.name} oversteps and ${batter.name} clubs ${runsOnBat}! Free Hit coming up!`
        : `NO BALL! ${bowler.name} oversteps — 1 extra and a Free Hit next ball!`;
    case 'bye':
      return `Beats the bat and the keeper! They sneak a bye.`;
    case 'legbye':
      return `Off the pads into the leg side, 1 leg bye taken.`;
    case 'runout':
      return `RUN OUT! Direct hit${fielderName ? ` by ${fielderName}` : ''}! ${batter.name} is short of the crease!`;
    case 'wicket':
      if (dismissalType === 'bowled') {
        return `BOWLED! ${bowler.name} rattles the stumps! ${batter.name} has to walk!`;
      }
      if (dismissalType === 'lbw') {
        return `OUT LBW! ${bowler.name} traps ${batter.name} plumb in front!`;
      }
      if (dismissalType === 'stumped') {
        return `STUMPED! ${batter.name} beaten in flight, sharp glovework${fielderName ? ` by ${fielderName}` : ''}!`;
      }
      return `WICKET! ${batter.name} holes out off ${bowler.name}${fielderName ? `, safe catch by ${fielderName}` : ''}!`;
  }
}

export function applyImpactSubstitution(
  match: MatchState,
  teamSide: FranchiseCode,
  subInId: string,
  subOutId: string,
  playerMap: ReadonlyMap<string, Player>
): { match: MatchState; applied: boolean; reason?: string } {
  const inn = match.currentInnings === 1 ? match.innings1 : match.innings2;
  if (!inn || match.status !== 'in_progress') {
    return { match, applied: false, reason: 'Match is not live.' };
  }

  // Track usage per team across the match
  const teamAlreadyUsed =
    (match.innings1.battingTeam === teamSide && match.innings1.impactSubUsed) ||
    (match.innings2?.battingTeam === teamSide && match.innings2.impactSubUsed);

  const check = canSubstituteImpactPlayer(
    match.teamXIs[teamSide],
    match.impactPools[teamSide],
    subInId,
    subOutId,
    Boolean(teamAlreadyUsed),
    playerMap,
    match.mode
  );
  if (!check.allowed) {
    return { match, applied: false, reason: check.reason };
  }

  const subInPlayer = playerMap.get(subInId)!;
  const nextXIs = {
    ...match.teamXIs,
    [teamSide]: match.teamXIs[teamSide].map((id) => (id === subOutId ? subInId : id)),
  };

  let nextInn1 = match.innings1;
  let nextInn2 = match.innings2;

  const updateInningsWithSub = (targetInn: InningsState): InningsState => {
    if (targetInn.battingTeam === teamSide) {
      // Cannot replace a batter who has already batted/been dismissed
      const outCard = targetInn.batters[subOutId];
      if (outCard && (outCard.balls > 0 || outCard.isOut)) {
        return targetInn;
      }
      const nextOrder = targetInn.battingOrder.map((id) => (id === subOutId ? subInId : id));
      const nextBatters = { ...targetInn.batters };
      delete nextBatters[subOutId];
      nextBatters[subInId] = createBatterScorecard(subInPlayer);
      return {
        ...targetInn,
        battingOrder: nextOrder,
        batters: nextBatters,
        impactSubUsed: true,
        impactSubOutId: subOutId,
        impactSubInId: subInId,
      };
    }
    return {
      ...targetInn,
      impactSubUsed: true,
      impactSubOutId: subOutId,
      impactSubInId: subInId,
    };
  };

  if (match.currentInnings === 1) {
    nextInn1 = updateInningsWithSub(match.innings1);
  } else if (match.innings2) {
    nextInn2 = updateInningsWithSub(match.innings2);
  }

  return {
    applied: true,
    match: {
      ...match,
      teamXIs: nextXIs,
      innings1: nextInn1,
      innings2: nextInn2,
    },
  };
}

export function simulateSuperOvers(match: MatchState, players: ReadonlyMap<string, Player>) {
  const rng = new SeededRNG(match.rngState);
  const rounds: NonNullable<MatchState['superOver']>['rounds'] = [];
  const playOver = (team: FranchiseCode, opponent: FranchiseCode, target?: number) => {
    const leaders = (id: string) => id === match.captainIds[team] ? 2 : id === match.viceCaptainIds?.[team] ? 1 : 0;
    const batters = match.teamXIs[team].map(id => players.get(id)).filter((p): p is Player => Boolean(p))
      .sort((a, b) => (b.derivedRatings.deathBat + b.derivedRatings.batting + leaders(b.id)) -
        (a.derivedRatings.deathBat + a.derivedRatings.batting + leaders(a.id))).slice(0, 3);
    const bowlers = match.teamXIs[opponent].map(id => players.get(id)).filter((p): p is Player => Boolean(p))
      .sort((a, b) => Number(isViableBowler(b)) - Number(isViableBowler(a)) ||
        b.derivedRatings.deathBowl - a.derivedRatings.deathBowl);
    const bowler = bowlers[0];
    const result = { team, runs: 0, wickets: 0, balls: 0, deliveries: [] as string[] };
    let striker = 0;
    let nonStriker = 1;
    let freeHit = false;
    while (result.balls < 6 && result.wickets < Math.max(1, Math.min(2, batters.length - 1)) &&
      (target === undefined || result.runs < target) && result.deliveries.length < 60) {
      const batter = batters[striker];
      const edge = Math.max(-0.3, Math.min(0.3,
        ((batter?.derivedRatings.deathBat ?? 65) - (bowler?.derivedRatings.deathBowl ?? 65)) / 100));
      const ball = rng.weightedPick([
        { item: '0', weight: 0.24 }, { item: '1', weight: 0.30 }, { item: '2', weight: 0.08 },
        { item: '3', weight: 0.01 }, { item: '4', weight: 0.17 * (1 + edge) },
        { item: '6', weight: 0.11 * (1 + edge) }, { item: 'W', weight: freeHit ? 0 : 0.07 * (1 - edge) },
        { item: 'Wd', weight: 0.025 }, { item: 'Nb', weight: 0.008 },
      ]);
      result.deliveries.push(ball);
      if (ball === 'Wd' || ball === 'Nb') {
        result.runs++;
        if (ball === 'Nb') freeHit = true;
        continue;
      }
      result.balls++;
      freeHit = false;
      if (ball === 'W') {
        result.wickets++;
        striker = result.wickets + 1;
      } else {
        const runs = Number(ball);
        result.runs += runs;
        if (runs % 2) [striker, nonStriker] = [nonStriker, striker];
      }
    }
    return result;
  };
  let firstTeam = match.innings2!.battingTeam;
  let secondTeam = match.innings1.battingTeam;
  for (;;) {
    const first = playOver(firstTeam, secondTeam);
    const second = playOver(secondTeam, firstTeam, first.runs + 1);
    rounds.push({ first, second });
    if (first.runs !== second.runs) {
      return { winner: first.runs > second.runs ? firstTeam : secondTeam, rounds, rngState: rng.getState() };
    }
    [firstTeam, secondTeam] = [secondTeam, firstTeam];
  }
}

function finalizeCompletedMatch(
  match: MatchState,
  playerMap: ReadonlyMap<string, Player>
): MatchState {
  const inn1 = match.innings1;
  const inn2 = match.innings2!;
  let winner: FranchiseCode | 'TIE' = 'TIE';
  let resultSummary = '';
  let superOver: MatchState['superOver'];
  let rngState = match.rngState;

  if (inn2.totalRuns > inn1.totalRuns) {
    winner = inn2.battingTeam;
    const wicketsRemaining = inn2.maxWickets - inn2.wickets;
    resultSummary = `${FRANCHISE_MAP[winner].shortName} won by ${wicketsRemaining} wicket${
      wicketsRemaining === 1 ? '' : 's'
    }`;
  } else if (inn1.totalRuns > inn2.totalRuns) {
    winner = inn1.battingTeam;
    const margin = inn1.totalRuns - inn2.totalRuns;
    resultSummary = `${FRANCHISE_MAP[winner].shortName} won by ${margin} run${
      margin === 1 ? '' : 's'
    }`;
  } else {
    const result = simulateSuperOvers(match, playerMap);
    winner = result.winner;
    superOver = { winner: result.winner, rounds: result.rounds };
    rngState = result.rngState;
    resultSummary = `${FRANCHISE_MAP[winner].shortName} won the Super Over`;
  }

  // Compute Player of the Match
  const scores = new Map<string, number>();
  const addBatPoints = (inn: InningsState, isWinner: boolean) => {
    for (const b of Object.values(inn.batters)) {
      if (b.balls === 0 && b.runs === 0) continue;
      let pts = b.runs + b.fours * 1 + b.sixes * 2;
      if (b.balls >= 10) {
        const sr = (b.runs / b.balls) * 100;
        if (sr >= 160) pts += 12;
      }
      if (isWinner) pts += 10;
      scores.set(b.playerId, (scores.get(b.playerId) ?? 0) + pts);
    }
  };
  const addBowlPoints = (inn: InningsState, isWinner: boolean) => {
    for (const bw of Object.values(inn.bowlers)) {
      let pts = bw.wickets * 28 + bw.dots * 1 + bw.maidens * 12;
      if (bw.oversBalls >= 12) {
        const econ = (bw.runsConceded / bw.oversBalls) * 6;
        if (econ <= 7.0) pts += 14;
      }
      if (isWinner) pts += 10;
      scores.set(bw.playerId, (scores.get(bw.playerId) ?? 0) + pts);
    }
  };

  addBatPoints(inn1, winner === inn1.battingTeam);
  addBowlPoints(inn1, winner === inn1.bowlingTeam);
  addBatPoints(inn2, winner === inn2.battingTeam);
  addBowlPoints(inn2, winner === inn2.bowlingTeam);

  let potmId: string | null = null;
  let bestPts = -1;
  for (const [pid, pts] of scores.entries()) {
    if (pts > bestPts && playerMap.has(pid)) {
      bestPts = pts;
      potmId = pid;
    }
  }

  return {
    ...match,
    status: 'completed',
    winner,
    resultSummary,
    playerOfTheMatchId: potmId,
    superOver,
    rngState,
  };
}

export function stepNextBall(
  match: MatchState,
  venue: Venue,
  playerMap: ReadonlyMap<string, Player>,
  manualBowlerId?: string
): MatchState {
  if (match.status === 'completed') return match;

  const rng = new SeededRNG(match.rngState);
  let inn = match.currentInnings === 1 ? { ...match.innings1 } : { ...match.innings2! };

  if (inn.isCompleted) {
    if (match.currentInnings === 1) {
      const inn2 = createInningsState(
        2,
        match.bowlingFirst,
        match.battingFirst,
        match.teamXIs[match.bowlingFirst],
        match.mode,
        match.innings1.totalRuns + 1,
        playerMap
      );
      return {
        ...match,
        currentInnings: 2,
        innings2: inn2,
        rngState: rng.getState(),
      };
    }
    return finalizeCompletedMatch(match, playerMap);
  }

  const rules = AUCTION_MODE_RULES[match.mode];
  const bowlingXI = match.teamXIs[inn.bowlingTeam];

  // Select bowler at start of over
  if (!inn.currentBowlerId) {
    const eligible = getEligibleBowlers(inn, bowlingXI, playerMap);
    const chosenBowler =
      (manualBowlerId && eligible.find((b) => b.id === manualBowlerId)) ||
      selectAutoBowler(inn, match, venue, playerMap);
    inn.currentBowlerId = chosenBowler.id;
    inn.currentOverBalls = [];
    inn.currentOverRunsConceded = 0;
  }

  const bowler = playerMap.get(inn.currentBowlerId)!;
  const striker = playerMap.get(inn.strikerId!)!;
  const nonStriker = inn.nonStrikerId ? playerMap.get(inn.nonStrikerId) ?? null : null;

  inn.batters = { ...inn.batters };
  inn.bowlers = { ...inn.bowlers };
  const batterCard = { ...(inn.batters[striker.id] ?? createBatterScorecard(striker)) };
  const bowlerCard = { ...(inn.bowlers[bowler.id] ?? createBowlerScorecard(bowler)) };

  const currentOver = Math.floor(inn.legalBalls / 6);
  const phase =
    currentOver < rules.powerplayOvers
      ? 'pp'
      : currentOver >= inn.maxOvers - 4
      ? 'death'
      : 'mid';

  // Compute contextual batting vs bowling edge calibrated to TATA IPL 2023-2025
  const batPhaseSkill =
    phase === 'pp'
      ? striker.derivedRatings.powerplayBat
      : phase === 'death'
      ? striker.derivedRatings.deathBat
      : striker.derivedRatings.middleBat;
  const bowlPhaseSkill =
    phase === 'pp'
      ? bowler.derivedRatings.powerplayBowl
      : phase === 'death'
      ? bowler.derivedRatings.deathBowl
      : bowler.derivedRatings.middleBowl;

  const matchupBat =
    bowler.bowlingCategory === 'pace'
      ? striker.derivedRatings.vsPace
      : striker.derivedRatings.vsSpin;
  const matchupBowl =
    striker.battingHand === 'Left-hand'
      ? bowler.derivedRatings.vsLeftHand
      : bowler.derivedRatings.vsRightHand;

  // Sample-size-adjusted venue suitability from verified Cricsheet venue records
  const batVenueRec = striker.historicalStats.venueStats?.find((v) => v.venueId === venue.id);
  const batVenueBoost =
    batVenueRec && batVenueRec.ballsFaced >= 30 && batVenueRec.strikeRate && striker.historicalStats.strikeRate
      ? 1 + Math.max(-0.04, Math.min(0.05, ((batVenueRec.strikeRate - striker.historicalStats.strikeRate) / 250) * (batVenueRec.ballsFaced / (batVenueRec.ballsFaced + 60))))
      : 1.0;
  const bowlVenueRec = bowler.historicalStats.venueStats?.find((v) => v.venueId === venue.id);
  const bowlVenueBoost =
    bowlVenueRec && bowlVenueRec.ballsBowled >= 30 && bowlVenueRec.economy && bowler.historicalStats.economy
      ? 1 + Math.max(-0.04, Math.min(0.05, ((bowler.historicalStats.economy - bowlVenueRec.economy) / 14) * (bowlVenueRec.ballsBowled / (bowlVenueRec.ballsBowled + 60))))
      : 1.0;

  const batSkill =
    (batPhaseSkill * 0.65 + matchupBat * 0.35) * striker.derivedRatings.formModifier * batVenueBoost;
  const bowlSkill =
    (bowlPhaseSkill * 0.65 + matchupBowl * 0.35) * bowler.derivedRatings.formModifier * bowlVenueBoost;

  // Home ground subtle advantage
  const batHomeBoost = venue.homeFranchises.includes(inn.battingTeam) ? 1.02 : 1.0;
  const bowlHomeBoost = venue.homeFranchises.includes(inn.bowlingTeam) ? 1.02 : 1.0;

  // Settling & confidence & fatigue
  const settleMod =
    batterCard.ballsSettled < 4
      ? 0.94
      : batterCard.ballsSettled >= 18
      ? 1.08
      : 1.02;
  const fatigueMod =
    bowlerCard.oversBalls >= 18 && bowlerCard.runsConceded > 36 ? 0.93 : 1.0;

  // Pitch, boundary, weather, dew
  const pitchBatFactor = venue.battingFriendly;
  const boundaryFactor = 1 / venue.boundarySizeFactor; // small boundary -> higher 4/6 rate
  const bowlPitchAid =
    bowler.bowlingCategory === 'pace'
      ? venue.paceAssistance * (match.conditions.weather === 'overcast' ? 1.06 : 1.0)
      : venue.spinAssistance * (match.conditions.hasDew && inn.inningsNumber === 2 ? 0.88 : 1.0);
  const dewBatBoost = match.conditions.hasDew && inn.inningsNumber === 2 ? 1.06 : 1.0;

  const skillDelta = (batSkill * batHomeBoost * settleMod * dewBatBoost - bowlSkill * bowlHomeBoost * bowlPitchAid * fatigueMod) / 100;

  // Chase pressure / Required Run Rate
  let rrrAggression = 1.0;
  let rrrWicketRisk = 1.0;
  if (inn.inningsNumber === 2 && inn.target) {
    const ballsLeft = Math.max(1, inn.maxOvers * 6 - inn.legalBalls);
    const runsReq = inn.target - inn.totalRuns;
    const rrr = (runsReq / ballsLeft) * 6;
    if (rrr >= 12.5) {
      rrrAggression = 1.24;
      rrrWicketRisk = 1.28;
    } else if (rrr >= 10.0) {
      rrrAggression = 1.12;
      rrrWicketRisk = 1.12;
    } else if (rrr <= 6.5) {
      rrrAggression = 0.88;
      rrrWicketRisk = 0.8;
    }
  }

  // Phase aggression
  const phaseBoundaryMod = phase === 'pp' ? 1.16 : phase === 'death' ? 1.36 : 0.92;
  const phaseWicketMod = phase === 'pp' ? 0.92 : phase === 'death' ? 1.34 : 0.86;
  const avgField = getAvgFieldingRating(bowlingXI, playerMap);
  const fieldSaveMod = 1 - (avgField - 75) * 0.004;

  // Base T20 probability weights (~9.0 RPO baseline, ~6.2 wickets/20 overs)
  const wWide = 0.032 * (match.conditions.hasDew && inn.inningsNumber === 2 ? 1.25 : 1.0);
  const wNoBall = 0.008;
  const wBye = 0.005;
  const wLegBye = 0.013;

  const attackScale = Math.max(0.65, Math.min(1.55, (1 + skillDelta * 0.85) * pitchBatFactor * rrrAggression));
  const defenseScale = Math.max(0.65, Math.min(1.55, 1 - skillDelta * 0.75));

  const wDot = 0.30 * defenseScale * (phase === 'death' ? 0.78 : 1.0);
  const wSingle = 0.35 * (phase === 'mid' ? 1.12 : 0.96);
  const wTwo = 0.072 * fieldSaveMod;
  const wThree = 0.006;
  const wFour = 0.132 * attackScale * phaseBoundaryMod * boundaryFactor * fieldSaveMod;
  const wSix = 0.074 * attackScale * phaseBoundaryMod * boundaryFactor * (inn.freeHitNext ? 1.35 : 1.0);

  const wicketsLeftRatio = Math.max(0.2, (inn.maxWickets - inn.wickets) / inn.maxWickets);
  const tailRisk = batterCard.ballsSettled === 0 && striker.derivedRatings.batting < 55 ? 1.55 : 1.0;
  const wWicket = inn.freeHitNext
    ? 0
    : 0.044 * defenseScale * phaseWicketMod * rrrWicketRisk * tailRisk * (1.12 - wicketsLeftRatio * 0.15);
  const wRunOut = 0.006 * (2 - fieldSaveMod);

  const outcome = rng.weightedPick<DeliveryOutcomeType>([
    { item: 'dot', weight: wDot },
    { item: 'single', weight: wSingle },
    { item: 'two', weight: wTwo },
    { item: 'three', weight: wThree },
    { item: 'four', weight: wFour },
    { item: 'six', weight: wSix },
    { item: 'wicket', weight: wWicket },
    { item: 'wide', weight: wWide },
    { item: 'noball', weight: wNoBall },
    { item: 'bye', weight: wBye },
    { item: 'legbye', weight: wLegBye },
    { item: 'runout', weight: wRunOut },
  ]);

  const wasFreeHit = inn.freeHitNext;
  let isLegal = true;
  let runsOffBat = 0;
  let extrasOnBall = 0;
  let bowlerRuns = 0;
  let isWicket = false;
  let dismissalType: DismissalType | undefined;
  let dismissedBatterId: string | undefined;
  let fielderId: string | undefined;
  let nextFreeHit = false;
  let rotateStrike = false;

  const keeperId = match.keeperIds[inn.bowlingTeam] ?? bowlingXI[0];
  const randomFielderId = rng.pick(bowlingXI);
  const fielderName = playerMap.get(randomFielderId)?.name;

  switch (outcome) {
    case 'dot':
      bowlerCard.dots += 1;
      batterCard.ballsSettled += 1;
      batterCard.confidence = Math.max(0.85, batterCard.confidence - 0.01);
      break;
    case 'single':
      runsOffBat = 1;
      bowlerRuns = 1;
      rotateStrike = true;
      batterCard.ballsSettled += 1;
      break;
    case 'two':
      runsOffBat = 2;
      bowlerRuns = 2;
      batterCard.ballsSettled += 1;
      break;
    case 'three':
      runsOffBat = 3;
      bowlerRuns = 3;
      rotateStrike = true;
      batterCard.ballsSettled += 1;
      break;
    case 'four':
      runsOffBat = 4;
      bowlerRuns = 4;
      batterCard.fours += 1;
      batterCard.ballsSettled += 1;
      batterCard.confidence = Math.min(1.15, batterCard.confidence + 0.04);
      break;
    case 'six':
      runsOffBat = 6;
      bowlerRuns = 6;
      batterCard.sixes += 1;
      batterCard.ballsSettled += 1;
      batterCard.confidence = Math.min(1.18, batterCard.confidence + 0.06);
      break;
    case 'wide':
      isLegal = false;
      extrasOnBall = 1;
      bowlerRuns = 1;
      inn.extras = {
        ...inn.extras,
        wides: inn.extras.wides + 1,
        total: inn.extras.total + 1,
      };
      bowlerCard.wides += 1;
      // Preserve Free Hit if previous ball was a no-ball!
      nextFreeHit = wasFreeHit;
      break;
    case 'noball': {
      isLegal = false;
      const batHitRoll = rng.next();
      runsOffBat = batHitRoll < 0.45 ? 0 : batHitRoll < 0.75 ? 1 : batHitRoll < 0.92 ? 4 : 6;
      if (runsOffBat === 4) batterCard.fours += 1;
      if (runsOffBat === 6) batterCard.sixes += 1;
      if (runsOffBat % 2 === 1) rotateStrike = true;
      extrasOnBall = 1;
      bowlerRuns = 1 + runsOffBat;
      inn.extras = {
        ...inn.extras,
        noBalls: inn.extras.noBalls + 1,
        total: inn.extras.total + 1,
      };
      bowlerCard.noBalls += 1;
      nextFreeHit = true;
      break;
    }
    case 'bye': {
      extrasOnBall = 1;
      rotateStrike = true;
      inn.extras = {
        ...inn.extras,
        byes: inn.extras.byes + 1,
        total: inn.extras.total + 1,
      };
      break;
    }
    case 'legbye': {
      extrasOnBall = 1;
      rotateStrike = true;
      inn.extras = {
        ...inn.extras,
        legByes: inn.extras.legByes + 1,
        total: inn.extras.total + 1,
      };
      break;
    }
    case 'wicket': {
      isWicket = true;
      dismissedBatterId = striker.id;
      const wTypeRoll = rng.next();
      if (bowler.bowlingCategory === 'spin' && wTypeRoll < 0.14) {
        dismissalType = 'stumped';
        fielderId = keeperId;
      } else if (wTypeRoll < 0.28) {
        dismissalType = 'bowled';
      } else if (wTypeRoll < 0.42) {
        dismissalType = 'lbw';
      } else {
        dismissalType = 'caught';
        fielderId = randomFielderId;
      }
      bowlerCard.wickets += 1;
      bowlerCard.dots += 1;
      batterCard.isOut = true;
      batterCard.dismissalText =
        dismissalType === 'bowled'
          ? `b ${bowler.name}`
          : dismissalType === 'lbw'
          ? `lbw b ${bowler.name}`
          : dismissalType === 'stumped'
          ? `st ${playerMap.get(keeperId)?.name ?? 'wk'} b ${bowler.name}`
          : `c ${fielderName ?? 'sub'} b ${bowler.name}`;
      break;
    }
    case 'runout': {
      isWicket = true;
      dismissalType = 'run out';
      fielderId = randomFielderId;
      // 70% striker out, 30% non-striker out
      const nonStrikerOut = nonStriker && rng.next() < 0.3;
      dismissedBatterId = nonStrikerOut ? nonStriker!.id : striker.id;
      if (nonStrikerOut && nonStriker) {
        const nsCard = { ...(inn.batters[nonStriker.id] ?? createBatterScorecard(nonStriker)) };
        nsCard.isOut = true;
        nsCard.dismissalText = `run out (${fielderName ?? 'sub'})`;
        inn.batters[nonStriker.id] = nsCard;
      } else {
        batterCard.isOut = true;
        batterCard.dismissalText = `run out (${fielderName ?? 'sub'})`;
      }
      bowlerCard.dots += 1;
      break;
    }
  }

  const totalRunsOnBall = runsOffBat + extrasOnBall;
  inn.totalRuns += totalRunsOnBall;
  inn.currentOverRunsConceded += bowlerRuns;

  // Update batter stats (wides do not count as a ball faced by batter)
  if (outcome !== 'wide') {
    batterCard.balls += 1;
    batterCard.runs += runsOffBat;
    batterCard.strikeRate =
      batterCard.balls > 0 ? Number(((batterCard.runs / batterCard.balls) * 100).toFixed(2)) : 0;
  }
  inn.batters[striker.id] = batterCard;

  // Update bowler stats
  if (isLegal) {
    bowlerCard.oversBalls += 1;
    inn.legalBalls += 1;
  }
  bowlerCard.runsConceded += bowlerRuns;
  bowlerCard.oversDisplay = formatOversDisplay(bowlerCard.oversBalls);
  bowlerCard.economy =
    bowlerCard.oversBalls > 0
      ? Number(((bowlerCard.runsConceded / bowlerCard.oversBalls) * 6).toFixed(2))
      : 0;
  inn.bowlers[bowler.id] = bowlerCard;

  // Update partnership
  if (inn.activePartnership) {
    inn.activePartnership = {
      ...inn.activePartnership,
      runs: inn.activePartnership.runs + totalRunsOnBall,
      balls: inn.activePartnership.balls + (isLegal ? 1 : 0),
    };
  }

  // Handle wicket fall & new batter
  if (isWicket && dismissedBatterId) {
    inn.wickets += 1;
    const outBatter = playerMap.get(dismissedBatterId)!;
    const outCard = inn.batters[dismissedBatterId];
    inn.fallOfWickets = [
      ...inn.fallOfWickets,
      {
        wicketNumber: inn.wickets,
        score: inn.totalRuns,
        oversDisplay: formatOversDisplay(inn.legalBalls),
        batterId: dismissedBatterId,
        batterName: outBatter.name,
        dismissalText: outCard.dismissalText,
      },
    ];
    if (inn.activePartnership) {
      inn.partnerships = [...inn.partnerships, inn.activePartnership];
    }

    if (inn.wickets < inn.maxWickets && inn.nextBatterIndex < inn.battingOrder.length) {
      const incomingId = inn.battingOrder[inn.nextBatterIndex];
      inn.nextBatterIndex += 1;
      if (dismissedBatterId === inn.strikerId) {
        inn.strikerId = incomingId;
      } else {
        inn.nonStrikerId = incomingId;
      }
      if (inn.strikerId && inn.nonStrikerId) {
        inn.activePartnership = {
          batter1Id: inn.strikerId,
          batter2Id: inn.nonStrikerId,
          runs: 0,
          balls: 0,
          wicketNumber: inn.wickets + 1,
        };
      }
    } else {
      inn.activePartnership = null;
      inn.isCompleted = true;
    }
  }

  // Strike rotation on runs
  if (!inn.isCompleted && rotateStrike && inn.strikerId && inn.nonStrikerId) {
    [inn.strikerId, inn.nonStrikerId] = [inn.nonStrikerId, inn.strikerId];
  }

  // End of over check
  const overCompleted = isLegal && inn.legalBalls > 0 && inn.legalBalls % 6 === 0;
  if (overCompleted) {
    if (inn.currentOverRunsConceded === 0) {
      bowlerCard.maidens += 1;
      inn.bowlers[bowler.id] = bowlerCard;
    }
    if (!inn.isCompleted && inn.strikerId && inn.nonStrikerId) {
      [inn.strikerId, inn.nonStrikerId] = [inn.nonStrikerId, inn.strikerId];
    }
    inn.lastBowlerId = inn.currentBowlerId;
    inn.currentBowlerId = null;
  }

  // Innings completion checks (max overs or target chased)
  if (inn.legalBalls >= inn.maxOvers * 6 || inn.wickets >= inn.maxWickets) {
    inn.isCompleted = true;
  }
  if (inn.inningsNumber === 2 && inn.target !== null && inn.totalRuns >= inn.target) {
    inn.isCompleted = true;
  }
  if (inn.isCompleted && inn.activePartnership) {
    inn.partnerships = [...inn.partnerships, inn.activePartnership];
    inn.activePartnership = null;
  }

  inn.freeHitNext = nextFreeHit;

  const updatedMatchPreview: MatchState = {
    ...match,
    innings1: match.currentInnings === 1 ? inn : match.innings1,
    innings2: match.currentInnings === 2 ? inn : match.innings2,
  };
  const winProb = estimateWinProbability(updatedMatchPreview, venue, playerMap);

  const ballInOverDisplay = isLegal
    ? ((inn.legalBalls - 1) % 6) + 1
    : (inn.legalBalls % 6) + 1;

  const event: BallEvent = {
    id: `${match.id}_i${inn.inningsNumber}_b${inn.allBalls.length + 1}`,
    innings: inn.inningsNumber,
    over: currentOver,
    ballInOver: ballInOverDisplay,
    legalBallIndex: inn.legalBalls,
    bowlerId: bowler.id,
    batterId: striker.id,
    nonStrikerId: nonStriker?.id ?? '',
    outcome,
    runsOffBat,
    extras: extrasOnBall,
    totalRunsOnBall,
    isLegalDelivery: isLegal,
    isFreeHit: wasFreeHit,
    isWicket,
    dismissedBatterId,
    dismissalType,
    fielderId,
    scoreAfter: inn.totalRuns,
    wicketsAfter: inn.wickets,
    oversDisplayAfter: formatOversDisplay(inn.legalBalls),
    commentary: buildCommentary(
      striker,
      bowler,
      outcome,
      runsOffBat,
      dismissalType,
      fielderName ?? playerMap.get(fielderId ?? '')?.name,
      wasFreeHit
    ),
    winProbabilityBatting: winProb,
  };

  inn.currentOverBalls = [...inn.currentOverBalls, event];
  inn.allBalls = [...inn.allBalls, event];

  let nextMatch: MatchState = {
    ...match,
    innings1: match.currentInnings === 1 ? inn : match.innings1,
    innings2: match.currentInnings === 2 ? inn : match.innings2,
    rngState: rng.getState(),
  };

  // Auto-transition innings 1 -> 2 or complete match when finished
  if (inn.isCompleted) {
    if (match.currentInnings === 1) {
      const inn2 = createInningsState(
        2,
        match.bowlingFirst,
        match.battingFirst,
        match.teamXIs[match.bowlingFirst],
        match.mode,
        inn.totalRuns + 1,
        playerMap
      );
      nextMatch = {
        ...nextMatch,
        currentInnings: 2,
        innings2: inn2,
      };
    } else {
      nextMatch = finalizeCompletedMatch(nextMatch, playerMap);
    }
  }

  return nextMatch;
}

export function stepNextOver(
  initialMatch: MatchState,
  venue: Venue,
  playerMap: ReadonlyMap<string, Player>,
  manualBowlerId?: string
): MatchState {
  let match = initialMatch;
  if (match.status === 'completed') return match;

  const startInnings = match.currentInnings;
  const startInn = startInnings === 1 ? match.innings1 : match.innings2!;
  const targetOverCount = Math.floor(startInn.legalBalls / 6) + 1;
  let guard = 0;

  while (match.status === 'in_progress' && guard < 30) {
    guard++;
    if (match.currentInnings !== startInnings) break;
    match = stepNextBall(match, venue, playerMap, guard === 1 ? manualBowlerId : undefined);
    const afterInn = match.currentInnings === 1 ? match.innings1 : match.innings2!;
    if (match.currentInnings !== startInnings || afterInn.isCompleted) break;
    if (Math.floor(afterInn.legalBalls / 6) >= targetOverCount) break;
  }
  return match;
}

export function simulateCurrentInnings(
  initialMatch: MatchState,
  venue: Venue,
  playerMap: ReadonlyMap<string, Player>
): MatchState {
  let match = initialMatch;
  if (match.status === 'completed') return match;
  const startInnings = match.currentInnings;
  let guard = 0;
  while (match.status === 'in_progress' && match.currentInnings === startInnings && guard < 400) {
    guard++;
    match = stepNextBall(match, venue, playerMap);
  }
  return match;
}

export function simulateFullMatch(
  initialMatch: MatchState,
  venue: Venue,
  playerMap: ReadonlyMap<string, Player>
): MatchState {
  let match = initialMatch;
  let guard = 0;
  while (match.status !== 'completed' && guard < 800) {
    guard++;
    match = stepNextBall(match, venue, playerMap);
  }
  return match;
}
