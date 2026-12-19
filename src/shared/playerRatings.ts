import type {
  DerivedRatings,
  FormTag,
  HistoricalStats,
  PlayingRole,
  BowlingCategory,
  BattingHand,
} from './types.js';

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

/**
 * Sample-size shrinkage weight: approaches 1 as sample approaches prior*3,
 * preventing tiny samples (e.g. 6 balls) from producing extreme ratings.
 */
function sampleWeight(sample: number, prior: number): number {
  if (sample <= 0) return 0;
  return sample / (sample + prior);
}

export function deriveFormModifier(tag: FormTag): number {
  switch (tag) {
    case 'Hot':
      return 1.08;
    case 'Good':
      return 1.03;
    case 'Steady':
      return 1.0;
    case 'Cold':
      return 0.93;
  }
}

export function deriveSpecialties(
  role: PlayingRole,
  bowlingCategory: BowlingCategory,
  ratings: {
    batting: number;
    bowling: number;
    fielding: number;
    powerplayBat: number;
    middleBat: number;
    deathBat: number;
    powerplayBowl: number;
    middleBowl: number;
    deathBowl: number;
    vsPace: number;
    vsSpin: number;
  },
  hs?: HistoricalStats
): string[] {
  const tags: string[] = [];

  if (hs && (hs.ballsFaced ?? 0) >= 60) {
    if ((hs.strikeRate ?? 0) >= 152) tags.push('High strike rate');
    if ((hs.battingAvg ?? 0) >= 36) tags.push('Consistent scorer');
    if ((hs.boundaryPct ?? 0) >= 21) tags.push('Boundary hitter');
    if (hs.phaseStats.powerplay?.strikeRate && hs.phaseStats.powerplay.strikeRate >= 145) {
      tags.push('Powerplay aggressor');
    }
    if (hs.phaseStats.death?.strikeRate && hs.phaseStats.death.strikeRate >= 175) {
      tags.push('Death finisher');
    }
    if ((hs.matchupStats.vsSpin?.strikeRate ?? 0) >= 142 && (hs.matchupStats.vsSpin?.balls ?? 0) >= 40) {
      tags.push('Spin hitter');
    }
  }

  if (hs && (hs.ballsBowled ?? 0) >= 60 && bowlingCategory !== 'none') {
    if ((hs.economy ?? 99) <= 7.55) tags.push('Economy bowler');
    if ((hs.wickets ?? 0) >= 30 || ((hs.bowlingStrikeRate ?? 99) <= 17.5 && (hs.ballsBowled ?? 0) >= 120)) {
      tags.push('Wicket taker');
    }
    if (hs.phaseStats.powerplay?.economy && hs.phaseStats.powerplay.economy <= 7.4) {
      tags.push('Powerplay enforcer');
    }
    if (hs.phaseStats.middle?.economy && hs.phaseStats.middle.economy <= 7.5) {
      tags.push('Middle overs controller');
    }
    if (hs.phaseStats.death?.economy && hs.phaseStats.death.economy <= 9.2) {
      tags.push('Death specialist');
    }
  }

  // Fill with sensible role-based specialties when fewer than 2 data tags exist
  if (tags.length < 2) {
    if (role === 'Opening batter' && !tags.includes('Powerplay aggressor')) tags.push('Top-order anchor');
    if (role === 'Finisher' && !tags.includes('Death finisher')) tags.push('Death finisher');
    if (role === 'Wicketkeeper') tags.push('Glovework specialist');
    if (role === 'Middle-order batter' && ratings.middleBat >= 82) tags.push('Middle-order stabilizer');
    if (role === 'Batting all-rounder' || role === 'Bowling all-rounder') tags.push('Dual-skill utility');
    if (role === 'Swing bowler' && !tags.includes('Powerplay enforcer')) tags.push('New-ball swing');
    if (role === 'Death bowler' && !tags.includes('Death specialist')) tags.push('Yorker specialist');
    if (bowlingCategory === 'spin' && !tags.includes('Middle overs controller')) tags.push('Middle overs controller');
    if (role === 'Fast bowler' && ratings.bowling >= 84) tags.push('Express pace');
    if (ratings.fielding >= 88) tags.push('Elite fielder');
  }

  return Array.from(new Set(tags)).slice(0, 3);
}

export function inferFormFromSeasons(hs: HistoricalStats, fallback: FormTag): FormTag {
  const recent = hs.recentSeasons.filter((s) => s.season >= 2023).sort((a, b) => b.season - a.season);
  if (recent.length === 0) return fallback;

  const latestRuns = recent.reduce((acc, s) => acc + (s.runs ?? 0), 0);
  const latestBalls = recent.reduce((acc, s) => acc + (s.ballsFaced ?? 0), 0);
  const latestWkts = recent.reduce((acc, s) => acc + (s.wickets ?? 0), 0);
  const latestBowlBalls = recent.reduce((acc, s) => acc + (s.ballsBowled ?? 0), 0);
  const latestBowlRuns = recent.reduce((acc, s) => acc + (s.runsConceded ?? 0), 0);

  let score = 0;
  if (latestBalls >= 60) {
    const sr = (latestRuns / latestBalls) * 100;
    if (sr >= 158) score += 2;
    else if (sr >= 138) score += 1;
    else if (sr < 116) score -= 1;
    if (latestRuns >= 450) score += 1;
  }
  if (latestBowlBalls >= 60) {
    const econ = (latestBowlRuns / latestBowlBalls) * 6;
    if (econ <= 7.6) score += 2;
    else if (econ <= 8.6) score += 1;
    else if (econ >= 10.2) score -= 1;
    if (latestWkts >= 18) score += 1;
  }

  if (score >= 3) return 'Hot';
  if (score >= 1) return 'Good';
  if (score <= -1) return 'Cold';
  return fallback;
}

export interface RatingSeedInput {
  role: PlayingRole;
  battingHand: BattingHand;
  bowlingCategory: BowlingCategory;
  battingHint: number;
  bowlingHint: number;
  fieldingHint?: number;
  recentForm: FormTag;
  historicalStats?: HistoricalStats;
  isFromCricsheet?: boolean;
}

/**
 * Separates raw historical stats from derived gameplay ratings.
 * Uses sample-size-aware shrinkage so small samples never exaggerate player ratings.
 */
export function buildDerivedRatings(input: RatingSeedInput): DerivedRatings {
  const hs = input.historicalStats;
  let bat = input.battingHint;
  let bowl = input.bowlingHint;
  const field = input.fieldingHint ?? 74;

  const isFromCricsheet =
    Boolean(input.isFromCricsheet) ||
    hs?.dataProvenance?.status === 'cricsheet-imported';

  // Prefer recent 2023+ window weighted with career when available
  const batBallsSample = hs?.ballsFaced ?? 0;
  const bowlBallsSample = hs?.ballsBowled ?? 0;

  if (hs && batBallsSample >= 30 && hs.strikeRate && hs.battingAvg) {
    const w = sampleWeight(batBallsSample, 180) * 0.55;
    const srBonus = (hs.strikeRate - 132) * 0.24;
    const avgBonus = (hs.battingAvg - 26) * 0.34;
    const statBat = clamp(75 + srBonus + avgBonus, 30, 96);
    bat = clamp(bat * (1 - w) + statBat * w, 25, 97);
  }

  if (hs && bowlBallsSample >= 30 && hs.economy) {
    const w = sampleWeight(bowlBallsSample, 180) * 0.55;
    const econBonus = (8.3 - hs.economy) * 4.4;
    const srBonus = hs.bowlingStrikeRate ? (21 - hs.bowlingStrikeRate) * 0.72 : 0;
    const statBowl = clamp(74 + econBonus + srBonus, 25, 96);
    bowl = clamp(bowl * (1 - w) + statBowl * w, 15, 97);
  }

  // Phase batting profiles by role
  let ppBatOffset = 0;
  let midBatOffset = 0;
  let deathBatOffset = 0;
  switch (input.role) {
    case 'Opening batter':
      ppBatOffset = 5; midBatOffset = 0; deathBatOffset = -3; break;
    case 'Middle-order batter':
      ppBatOffset = -2; midBatOffset = 4; deathBatOffset = 1; break;
    case 'Finisher':
      ppBatOffset = -5; midBatOffset = 0; deathBatOffset = 8; break;
    case 'Wicketkeeper':
      ppBatOffset = 2; midBatOffset = 2; deathBatOffset = 3; break;
    case 'Batting all-rounder':
      ppBatOffset = 1; midBatOffset = 2; deathBatOffset = 4; break;
    case 'Bowling all-rounder':
      ppBatOffset = -4; midBatOffset = -1; deathBatOffset = 5; break;
    default:
      ppBatOffset = -6; midBatOffset = -4; deathBatOffset = 0;
  }

  // Phase bowling profiles by role
  let ppBowlOffset = 0;
  let midBowlOffset = 0;
  let deathBowlOffset = 0;
  switch (input.role) {
    case 'Fast bowler':
      ppBowlOffset = 3; midBowlOffset = 1; deathBowlOffset = 2; break;
    case 'Swing bowler':
      ppBowlOffset = 7; midBowlOffset = -1; deathBowlOffset = -4; break;
    case 'Death bowler':
      ppBowlOffset = -2; midBowlOffset = 0; deathBowlOffset = 8; break;
    case 'Off-spinner':
      ppBowlOffset = 2; midBowlOffset = 5; deathBowlOffset = -5; break;
    case 'Leg-spinner':
      ppBowlOffset = -3; midBowlOffset = 7; deathBowlOffset = -3; break;
    case 'Left-arm spinner':
      ppBowlOffset = 1; midBowlOffset = 6; deathBowlOffset = -4; break;
    case 'Bowling all-rounder':
      ppBowlOffset = 1; midBowlOffset = 2; deathBowlOffset = 1; break;
    default:
      ppBowlOffset = -2; midBowlOffset = 1; deathBowlOffset = -4;
  }

  // Sample-size-aware Cricsheet phase overrides
  if (hs?.phaseStats?.powerplay?.strikeRate && (hs.phaseStats.powerplay.balls ?? 0) >= 24 && bat >= 50) {
    const pw = sampleWeight(hs.phaseStats.powerplay.balls ?? 0, 90);
    ppBatOffset += (hs.phaseStats.powerplay.strikeRate - 135) * 0.16 * pw;
  }
  if (hs?.phaseStats?.middle?.strikeRate && (hs.phaseStats.middle.balls ?? 0) >= 24 && bat >= 50) {
    const pw = sampleWeight(hs.phaseStats.middle.balls ?? 0, 90);
    midBatOffset += (hs.phaseStats.middle.strikeRate - 128) * 0.14 * pw;
  }
  if (hs?.phaseStats?.death?.strikeRate && (hs.phaseStats.death.balls ?? 0) >= 24 && bat >= 50) {
    const pw = sampleWeight(hs.phaseStats.death.balls ?? 0, 90);
    deathBatOffset += (hs.phaseStats.death.strikeRate - 156) * 0.16 * pw;
  }
  if (hs?.phaseStats?.powerplay?.economy && (hs.phaseStats.powerplay.bowlBalls ?? 0) >= 24 && input.bowlingCategory !== 'none') {
    const pw = sampleWeight(hs.phaseStats.powerplay.bowlBalls ?? 0, 90);
    ppBowlOffset += (7.9 - hs.phaseStats.powerplay.economy) * 2.6 * pw;
  }
  if (hs?.phaseStats?.middle?.economy && (hs.phaseStats.middle.bowlBalls ?? 0) >= 24 && input.bowlingCategory !== 'none') {
    const pw = sampleWeight(hs.phaseStats.middle.bowlBalls ?? 0, 90);
    midBowlOffset += (7.9 - hs.phaseStats.middle.economy) * 2.5 * pw;
  }
  if (hs?.phaseStats?.death?.economy && (hs.phaseStats.death.bowlBalls ?? 0) >= 24 && input.bowlingCategory !== 'none') {
    const pw = sampleWeight(hs.phaseStats.death.bowlBalls ?? 0, 90);
    deathBowlOffset += (9.9 - hs.phaseStats.death.economy) * 2.6 * pw;
  }

  // Pace/Spin & LH/RH matchup ratings with sample shrinkage
  let vsPace = bat + (input.role === 'Opening batter' || input.role === 'Fast bowler' ? 2 : 0);
  let vsSpin = bat + (input.role === 'Middle-order batter' ? 3 : input.battingHand === 'Left-hand' ? 1 : 0);
  if (hs?.matchupStats?.vsPace?.strikeRate && (hs.matchupStats.vsPace.balls ?? 0) >= 24) {
    const pw = sampleWeight(hs.matchupStats.vsPace.balls ?? 0, 120);
    vsPace += (hs.matchupStats.vsPace.strikeRate - (hs.strikeRate ?? 132)) * 0.18 * pw;
  }
  if (hs?.matchupStats?.vsSpin?.strikeRate && (hs.matchupStats.vsSpin.balls ?? 0) >= 24) {
    const pw = sampleWeight(hs.matchupStats.vsSpin.balls ?? 0, 120);
    vsSpin += (hs.matchupStats.vsSpin.strikeRate - (hs.strikeRate ?? 130)) * 0.18 * pw;
  }

  let vsLeftHand = bowl + (input.role === 'Off-spinner' ? 5 : input.role === 'Left-arm spinner' ? -2 : 0);
  let vsRightHand = bowl + (input.role === 'Left-arm spinner' || input.role === 'Leg-spinner' ? 4 : 0);
  if (hs?.matchupStats?.vsLeftHand?.economy && (hs.matchupStats.vsLeftHand.balls ?? 0) >= 24 && input.bowlingCategory !== 'none') {
    const pw = sampleWeight(hs.matchupStats.vsLeftHand.balls ?? 0, 120);
    vsLeftHand += ((hs.economy ?? 8.2) - hs.matchupStats.vsLeftHand.economy) * 2.2 * pw;
  }
  if (hs?.matchupStats?.vsRightHand?.economy && (hs.matchupStats.vsRightHand.balls ?? 0) >= 24 && input.bowlingCategory !== 'none') {
    const pw = sampleWeight(hs.matchupStats.vsRightHand.balls ?? 0, 120);
    vsRightHand += ((hs.economy ?? 8.2) - hs.matchupStats.vsRightHand.economy) * 2.2 * pw;
  }

  const isPrimaryBowler = input.bowlingCategory !== 'none' && bowl >= 55;
  const isAllRounder = input.role.includes('all-rounder') || (bat >= 65 && bowl >= 65);
  const overall = clamp(
    isAllRounder
      ? bat * 0.50 + bowl * 0.42 + field * 0.08
      : isPrimaryBowler && bat < 55
      ? bowl * 0.90 + field * 0.10
      : bat * 0.90 + field * 0.10,
    40,
    98
  );

  const recentForm = hs && isFromCricsheet ? inferFormFromSeasons(hs, input.recentForm) : input.recentForm;

  const built = {
    batting: clamp(bat, 15, 98),
    bowling: clamp(bowl, 10, 98),
    fielding: clamp(field, 45, 98),
    overall,
    powerplayBat: clamp(bat + ppBatOffset, 15, 98),
    middleBat: clamp(bat + midBatOffset, 15, 98),
    deathBat: clamp(bat + deathBatOffset, 15, 98),
    powerplayBowl: input.bowlingCategory === 'none' ? 15 : clamp(bowl + ppBowlOffset, 15, 98),
    middleBowl: input.bowlingCategory === 'none' ? 15 : clamp(bowl + midBowlOffset, 15, 98),
    deathBowl: input.bowlingCategory === 'none' ? 15 : clamp(bowl + deathBowlOffset, 15, 98),
    vsPace: clamp(vsPace, 25, 98),
    vsSpin: clamp(vsSpin, 25, 98),
    vsLeftHand: clamp(vsLeftHand, 15, 98),
    vsRightHand: clamp(vsRightHand, 15, 98),
    recentForm,
    formModifier: deriveFormModifier(recentForm),
    isEstimated: !isFromCricsheet,
    sampleSizeBalls: (hs?.ballsFaced ?? 0) + (hs?.ballsBowled ?? 0),
    ratingSource: isFromCricsheet
      ? 'Calibrated from verified Cricsheet ball-by-ball records (sample-size adjusted)'
      : 'Estimated gameplay rating (no verified Cricsheet match records matched)',
  };

  return {
    ...built,
    specialties: deriveSpecialties(input.role, input.bowlingCategory, built, hs),
  };
}
