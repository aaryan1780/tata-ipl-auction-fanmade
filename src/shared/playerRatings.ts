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
 * Separates raw historical stats from gameplay ratings.
 * If Cricsheet ball-by-ball historical stats are present, calibrates ratings
 * directly from verified phase/matchup metrics; otherwise uses clearly labeled
 * estimated baseline ratings from role & verified summary profile.
 */
export function buildDerivedRatings(input: RatingSeedInput): DerivedRatings {
  const hs = input.historicalStats;
  let bat = input.battingHint;
  let bowl = input.bowlingHint;
  const field = input.fieldingHint ?? 74;

  const isFromCricsheet =
    Boolean(input.isFromCricsheet) ||
    hs?.dataProvenance?.status === 'cricsheet-imported';

  // Calibrate from historical stats if sufficient sample exists
  if (hs && (hs.runs ?? 0) > 100 && hs.strikeRate && hs.battingAvg) {
    const srBonus = (hs.strikeRate - 130) * 0.22;
    const avgBonus = (hs.battingAvg - 25) * 0.35;
    bat = clamp((bat * 0.65) + ((74 + srBonus + avgBonus) * 0.35), 30, 97);
  }

  if (hs && (hs.wickets ?? 0) > 10 && hs.economy && hs.bowlingStrikeRate) {
    const econBonus = (8.2 - hs.economy) * 4.2;
    const srBonus = (21 - hs.bowlingStrikeRate) * 0.8;
    bowl = clamp((bowl * 0.65) + ((74 + econBonus + srBonus) * 0.35), 20, 97);
  }

  // Phase batting profiles by role
  let ppBatOffset = 0;
  let midBatOffset = 0;
  let deathBatOffset = 0;
  switch (input.role) {
    case 'Opening batter':
      ppBatOffset = 5;
      midBatOffset = 0;
      deathBatOffset = -3;
      break;
    case 'Middle-order batter':
      ppBatOffset = -2;
      midBatOffset = 4;
      deathBatOffset = 1;
      break;
    case 'Finisher':
      ppBatOffset = -5;
      midBatOffset = 0;
      deathBatOffset = 8;
      break;
    case 'Wicketkeeper':
      ppBatOffset = 2;
      midBatOffset = 2;
      deathBatOffset = 3;
      break;
    case 'Batting all-rounder':
      ppBatOffset = 1;
      midBatOffset = 2;
      deathBatOffset = 4;
      break;
    case 'Bowling all-rounder':
      ppBatOffset = -4;
      midBatOffset = -1;
      deathBatOffset = 5;
      break;
    default:
      ppBatOffset = -6;
      midBatOffset = -4;
      deathBatOffset = 0;
  }

  // Phase bowling profiles by role
  let ppBowlOffset = 0;
  let midBowlOffset = 0;
  let deathBowlOffset = 0;
  switch (input.role) {
    case 'Fast bowler':
      ppBowlOffset = 3;
      midBowlOffset = 1;
      deathBowlOffset = 2;
      break;
    case 'Swing bowler':
      ppBowlOffset = 7;
      midBowlOffset = -1;
      deathBowlOffset = -4;
      break;
    case 'Death bowler':
      ppBowlOffset = -2;
      midBowlOffset = 0;
      deathBowlOffset = 8;
      break;
    case 'Off-spinner':
      ppBowlOffset = 2;
      midBowlOffset = 5;
      deathBowlOffset = -5;
      break;
    case 'Leg-spinner':
      ppBowlOffset = -3;
      midBowlOffset = 7;
      deathBowlOffset = -3;
      break;
    case 'Left-arm spinner':
      ppBowlOffset = 1;
      midBowlOffset = 6;
      deathBowlOffset = -4;
      break;
    case 'Bowling all-rounder':
      ppBowlOffset = 1;
      midBowlOffset = 2;
      deathBowlOffset = 1;
      break;
    default:
      ppBowlOffset = -2;
      midBowlOffset = 1;
      deathBowlOffset = -4;
  }

  // Apply verified Cricsheet phase overrides when imported
  if (hs?.phaseStats?.powerplay?.strikeRate && input.battingHint >= 50) {
    ppBatOffset += (hs.phaseStats.powerplay.strikeRate - 135) * 0.15;
  }
  if (hs?.phaseStats?.death?.strikeRate && input.battingHint >= 50) {
    deathBatOffset += (hs.phaseStats.death.strikeRate - 155) * 0.15;
  }
  if (hs?.phaseStats?.powerplay?.economy && input.bowlingCategory !== 'none') {
    ppBowlOffset += (7.8 - hs.phaseStats.powerplay.economy) * 2.5;
  }
  if (hs?.phaseStats?.death?.economy && input.bowlingCategory !== 'none') {
    deathBowlOffset += (9.8 - hs.phaseStats.death.economy) * 2.5;
  }

  const isPrimaryBowler =
    input.bowlingCategory !== 'none' && bowl >= 55;
  const isAllRounder =
    input.role.includes('all-rounder') || (bat >= 65 && bowl >= 65);
  const overall = clamp(
    isAllRounder
      ? bat * 0.50 + bowl * 0.42 + field * 0.08
      : isPrimaryBowler && bat < 55
      ? bowl * 0.90 + field * 0.10
      : bat * 0.90 + field * 0.10,
    40,
    98
  );

  // Pace/Spin & LH/RH matchup ratings
  const vsPace = clamp(
    bat + (input.role === 'Opening batter' || input.role === 'Fast bowler' ? 2 : 0),
    25,
    98
  );
  const vsSpin = clamp(
    bat + (input.role === 'Middle-order batter' ? 3 : input.battingHand === 'Left-hand' ? 1 : 0),
    25,
    98
  );
  const vsLeftHand = clamp(
    bowl + (input.role === 'Off-spinner' ? 5 : input.role === 'Left-arm spinner' ? -2 : 0),
    15,
    98
  );
  const vsRightHand = clamp(
    bowl + (input.role === 'Left-arm spinner' || input.role === 'Leg-spinner' ? 4 : 0),
    15,
    98
  );

  return {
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
    vsPace,
    vsSpin,
    vsLeftHand,
    vsRightHand,
    recentForm: input.recentForm,
    formModifier: deriveFormModifier(input.recentForm),
    isEstimated: !isFromCricsheet,
    ratingSource: isFromCricsheet
      ? 'Calibrated from imported Cricsheet ball-by-ball records'
      : 'Estimated gameplay rating (Starter Dataset; import Cricsheet JSON for ball-by-ball split calibration)',
  };
}
