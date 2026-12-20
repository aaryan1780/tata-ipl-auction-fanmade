import { AUCTION_MODE_RULES } from './constants.js';
import type {
  AcquiredPlayer,
  AuctionMode,
  AuctionTeamState,
  FranchiseCode,
  Player,
  SquadLineup,
  TradeProposal,
} from './types.js';

export interface SquadValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  overseasCount: number;
  bowlingOptionsCount: number;
  wicketkeeperCount: number;
}

export function isViableBowler(player: Player): boolean {
  return (
    player.bowlingCategory !== 'none' &&
    (player.derivedRatings.bowling >= 45 ||
      player.role.includes('bowler') ||
      player.role.includes('spinner') ||
      player.role.includes('all-rounder'))
  );
}

export function validateSquadLineup(
  lineup: SquadLineup,
  roster: readonly AcquiredPlayer[],
  playerMap: ReadonlyMap<string, Player>,
  mode: AuctionMode
): SquadValidationResult {
  const rules = AUCTION_MODE_RULES[mode];
  const errors: string[] = [];
  const warnings: string[] = [];

  const rosterIds = new Set(roster.map((r) => r.playerId));
  const uniqueXI = new Set(lineup.playingXI);

  if (lineup.playingXI.length !== rules.playingXISize) {
    errors.push(
      `Playing ${rules.playingXISize === 11 ? 'XI' : 'V'} must contain exactly ${rules.playingXISize} players (currently ${lineup.playingXI.length}).`
    );
  }

  if (uniqueXI.size !== lineup.playingXI.length) {
    errors.push('Playing lineup contains duplicate players.');
  }

  for (const pid of lineup.playingXI) {
    if (!rosterIds.has(pid)) {
      errors.push(`Player ${pid} is not in ${lineup.franchise}'s squad.`);
    }
  }

  let overseasCount = 0;
  let wicketkeeperCount = 0;
  let bowlingOptionsCount = 0;

  for (const pid of lineup.playingXI) {
    const p = playerMap.get(pid);
    if (!p) continue;
    if (p.isOverseas) overseasCount++;
    if (p.isWicketkeeper) wicketkeeperCount++;
    if (isViableBowler(p)) bowlingOptionsCount++;
  }

  if (overseasCount > rules.maxOverseasXI) {
    errors.push(
      `Maximum ${rules.maxOverseasXI} overseas players allowed in playing lineup (currently ${overseasCount}).`
    );
  }

  if (mode !== 'sprint5' && wicketkeeperCount < 1) {
    errors.push('Playing XI must include at least one wicketkeeper.');
  } else if (mode === 'sprint5' && wicketkeeperCount < 1) {
    const squadHasWK = roster.some((r) => playerMap.get(r.playerId)?.isWicketkeeper);
    if (squadHasWK) {
      errors.push('Include your wicketkeeper in the Sprint 5 starting lineup.');
    } else {
      warnings.push('No specialist wicketkeeper in squad; a batter will keep wickets.');
    }
  }

  const minBowlersRequired = Math.ceil(rules.matchOvers / rules.maxOversPerBowler);
  if (bowlingOptionsCount < minBowlersRequired) {
    errors.push(
      `Need at least ${minBowlersRequired} bowling options to complete ${rules.matchOvers} overs (max ${rules.maxOversPerBowler} overs/bowler). Currently ${bowlingOptionsCount}.`
    );
  }

  if (!lineup.captainId || !uniqueXI.has(lineup.captainId)) {
    errors.push('Select a Captain from the Playing lineup.');
  }
  if (!lineup.viceCaptainId || !uniqueXI.has(lineup.viceCaptainId)) {
    warnings.push('Consider assigning a Vice-Captain from the Playing lineup.');
  }
  if (lineup.captainId && lineup.viceCaptainId && lineup.captainId === lineup.viceCaptainId) {
    warnings.push('Captain and Vice-Captain are the same player.');
  }

  if (lineup.wicketkeeperId && !uniqueXI.has(lineup.wicketkeeperId)) {
    errors.push('Designated wicketkeeper must be in the Playing lineup.');
  }

  // Impact Player pool validation
  if (rules.impactPlayerAllowed) {
    for (const subId of lineup.impactPool) {
      if (!rosterIds.has(subId)) {
        errors.push(`Impact substitute ${subId} is not in squad.`);
      }
      if (uniqueXI.has(subId)) {
        errors.push('Impact substitute pool cannot include players already in Starting XI.');
      }
    }
    if (lineup.impactPool.length > 5) {
      errors.push('Maximum 5 Impact Player substitutes can be nominated.');
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    overseasCount,
    bowlingOptionsCount,
    wicketkeeperCount,
  };
}

/**
 * Checks whether an Impact Player substitution is legal under TATA IPL 2023+ rules:
 * - Only allowed when Impact Player rule is active (Mega Auction mode, 2023-2025)
 * - Max 1 Impact Player per team per match
 * - Cannot sub an overseas player IN if the starting XI already contained 4 overseas players
 */
export function canSubstituteImpactPlayer(
  startingXI: readonly string[],
  impactPool: readonly string[],
  subInId: string,
  subOutId: string,
  alreadyUsed: boolean,
  playerMap: ReadonlyMap<string, Player>,
  mode: AuctionMode
): { allowed: boolean; reason?: string } {
  const rules = AUCTION_MODE_RULES[mode];
  if (!rules.impactPlayerAllowed) {
    return { allowed: false, reason: 'Impact Player is not active in this mode.' };
  }
  if (alreadyUsed) {
    return { allowed: false, reason: 'Team has already used its Impact Player substitution.' };
  }
  if (!impactPool.includes(subInId)) {
    return { allowed: false, reason: 'Player is not in the nominated Impact Player pool.' };
  }
  if (!startingXI.includes(subOutId)) {
    return { allowed: false, reason: 'Replaced player must be in the starting XI.' };
  }

  const subInPlayer = playerMap.get(subInId);
  if (!subInPlayer) {
    return { allowed: false, reason: 'Unknown substitute player.' };
  }

  if (subInPlayer.isOverseas) {
    let startingOverseas = 0;
    for (const pid of startingXI) {
      if (playerMap.get(pid)?.isOverseas) startingOverseas++;
    }
    if (startingOverseas >= rules.maxOverseasXI) {
      return {
        allowed: false,
        reason: `Cannot introduce an overseas Impact Player because the starting XI already has ${startingOverseas} overseas players.`,
      };
    }
  }

  return { allowed: true };
}

/**
 * Auto-selects the strongest legal Playing XI/V, batting order, C/VC/WK,
 * powerplay/death bowlers, and Impact Player pool for a franchise.
 */
export function autoBuildSquadLineup(
  franchise: FranchiseCode,
  roster: readonly AcquiredPlayer[],
  playerMap: ReadonlyMap<string, Player>,
  mode: AuctionMode
): SquadLineup {
  const rules = AUCTION_MODE_RULES[mode];
  const players = roster
    .map((r) => playerMap.get(r.playerId))
    .filter((p): p is Player => Boolean(p))
    .sort((a, b) => b.derivedRatings.overall - a.derivedRatings.overall);

  const chosen: Player[] = [];
  const chosenIds = new Set<string>();
  let osCount = 0;

  const tryAdd = (p: Player): boolean => {
    if (chosenIds.has(p.id)) return false;
    if (chosen.length >= rules.playingXISize) return false;
    if (p.isOverseas && osCount >= rules.maxOverseasXI) return false;
    chosen.push(p);
    chosenIds.add(p.id);
    if (p.isOverseas) osCount++;
    return true;
  };

  // 1. Pick best Wicketkeeper first
  const bestWK = players.find((p) => p.isWicketkeeper);
  if (bestWK) tryAdd(bestWK);

  // 2. Ensure enough bowlers for match overs (min 5 for T20, 3 for Sprint5)
  const minBowlers = Math.ceil(rules.matchOvers / rules.maxOversPerBowler);
  const bowlers = players
    .filter((p) => isViableBowler(p))
    .sort((a, b) => b.derivedRatings.bowling - a.derivedRatings.bowling);

  let bowlerAdded = chosen.filter((p) => isViableBowler(p)).length;
  for (const b of bowlers) {
    if (bowlerAdded >= minBowlers) break;
    if (tryAdd(b)) bowlerAdded++;
  }

  // 3. Fill remaining slots with highest overall batters/all-rounders respecting OS limit
  for (const p of players) {
    if (chosen.length >= rules.playingXISize) break;
    tryAdd(p);
  }

  // 4. Sort chosen XI into logical T20 batting order
  const roleOrderScore = (p: Player): number => {
    switch (p.role) {
      case 'Opening batter':
        return 1;
      case 'Wicketkeeper':
        return p.derivedRatings.powerplayBat >= 84 ? 1.5 : 3.2;
      case 'Middle-order batter':
        return 2.5;
      case 'Batting all-rounder':
        return 3.8;
      case 'Finisher':
        return 4.3;
      case 'Bowling all-rounder':
        return 5.0;
      default:
        return 6.5 - p.derivedRatings.batting * 0.01;
    }
  };

  const orderedXI = [...chosen].sort((a, b) => {
    const diff = roleOrderScore(a) - roleOrderScore(b);
    if (Math.abs(diff) > 0.1) return diff;
    return b.derivedRatings.batting - a.derivedRatings.batting;
  });

  const xiBowlers = orderedXI
    .filter((p) => isViableBowler(p))
    .sort((a, b) => b.derivedRatings.bowling - a.derivedRatings.bowling);

  const ppBowlers = [...xiBowlers]
    .sort((a, b) => b.derivedRatings.powerplayBowl - a.derivedRatings.powerplayBowl)
    .slice(0, 3)
    .map((p) => p.id);

  const deathBowlers = [...xiBowlers]
    .sort((a, b) => b.derivedRatings.deathBowl - a.derivedRatings.deathBowl)
    .slice(0, 3)
    .map((p) => p.id);

  // Build 20-over (or 5-over) non-consecutive bowling plan
  const bowlingOrderPlan: string[] = [];
  if (xiBowlers.length > 0) {
    const overCounts = new Map<string, number>();
    let lastId: string | null = null;
    for (let over = 0; over < rules.matchOvers; over++) {
      const phase =
        over < rules.powerplayOvers ? 'pp' : over >= rules.matchOvers - 4 ? 'death' : 'mid';
      const candidates = xiBowlers
        .filter((b) => (overCounts.get(b.id) ?? 0) < rules.maxOversPerBowler && b.id !== lastId)
        .sort((a, b) => {
          const scoreA =
            phase === 'pp'
              ? a.derivedRatings.powerplayBowl
              : phase === 'death'
              ? a.derivedRatings.deathBowl
              : a.derivedRatings.middleBowl;
          const scoreB =
            phase === 'pp'
              ? b.derivedRatings.powerplayBowl
              : phase === 'death'
              ? b.derivedRatings.deathBowl
              : b.derivedRatings.middleBowl;
          return scoreB - scoreA;
        });
      const picked = candidates[0] ?? xiBowlers[0];
      bowlingOrderPlan.push(picked.id);
      overCounts.set(picked.id, (overCounts.get(picked.id) ?? 0) + 1);
      lastId = picked.id;
    }
  }

  const remainingBench = players.filter((p) => !chosenIds.has(p.id));
  const impactPool = rules.impactPlayerAllowed
    ? remainingBench
        .filter((p) => (osCount < rules.maxOverseasXI ? true : !p.isOverseas))
        .slice(0, 5)
        .map((p) => p.id)
    : [];

  const captain =
    orderedXI.find((p) => !p.isOverseas && p.derivedRatings.overall >= 82) ??
    orderedXI[0] ??
    null;
  const viceCaptain =
    orderedXI.find((p) => p.id !== captain?.id) ?? captain ?? null;
  const wk = orderedXI.find((p) => p.isWicketkeeper) ?? orderedXI[0] ?? null;

  return {
    franchise,
    playingXI: orderedXI.map((p) => p.id),
    impactPool,
    captainId: captain?.id ?? null,
    viceCaptainId: viceCaptain?.id ?? null,
    wicketkeeperId: wk?.id ?? null,
    powerplayBowlers: ppBowlers,
    deathBowlers,
    bowlingOrderPlan,
  };
}

export interface SquadStrengthReport {
  overallRating: number;
  battingRating: number;
  bowlingRating: number;
  fieldingRating: number;
  strengths: string[];
  weaknesses: string[];
}

export function analyzeSquadStrength(
  lineup: SquadLineup,
  playerMap: ReadonlyMap<string, Player>
): SquadStrengthReport {
  const xi = lineup.playingXI
    .map((id) => playerMap.get(id))
    .filter((p): p is Player => Boolean(p));

  if (xi.length === 0) {
    return {
      overallRating: 0,
      battingRating: 0,
      bowlingRating: 0,
      fieldingRating: 0,
      strengths: [],
      weaknesses: ['Playing lineup has no players selected'],
    };
  }

  const topBatters = [...xi]
    .sort((a, b) => b.derivedRatings.batting - a.derivedRatings.batting)
    .slice(0, Math.min(6, xi.length));
  const topBowlers = [...xi]
    .filter((p) => isViableBowler(p))
    .sort((a, b) => b.derivedRatings.bowling - a.derivedRatings.bowling)
    .slice(0, Math.min(5, xi.length));

  const battingRating = Math.round(
    topBatters.reduce((sum, p) => sum + p.derivedRatings.batting, 0) /
      Math.max(1, topBatters.length)
  );
  const bowlingRating = Math.round(
    topBowlers.reduce((sum, p) => sum + p.derivedRatings.bowling, 0) /
      Math.max(1, topBowlers.length)
  );
  const fieldingRating = Math.round(
    xi.reduce((sum, p) => sum + p.derivedRatings.fielding, 0) / xi.length
  );
  const overallRating = Math.round(battingRating * 0.48 + bowlingRating * 0.44 + fieldingRating * 0.08);

  const strengths: string[] = [];
  const weaknesses: string[] = [];

  const avgPPBat =
    topBatters.reduce((s, p) => s + p.derivedRatings.powerplayBat, 0) /
    Math.max(1, topBatters.length);
  const avgDeathBat =
    topBatters.reduce((s, p) => s + p.derivedRatings.deathBat, 0) /
    Math.max(1, topBatters.length);
  const avgDeathBowl =
    topBowlers.reduce((s, p) => s + p.derivedRatings.deathBowl, 0) /
    Math.max(1, topBowlers.length);
  const spinCount = topBowlers.filter((p) => p.bowlingCategory === 'spin').length;
  const paceCount = topBowlers.filter((p) => p.bowlingCategory === 'pace').length;

  if (avgPPBat >= 84) strengths.push('Explosive Powerplay batting unit');
  if (avgDeathBat >= 84) strengths.push('Strong finishing & death-over hitting');
  if (bowlingRating >= 84) strengths.push('High-quality bowling attack');
  if (avgDeathBowl >= 84) strengths.push('Reliable death-overs bowling');
  if (spinCount >= 2 && paceCount >= 3) strengths.push('Balanced pace & spin variety');
  if (fieldingRating >= 84) strengths.push('Elite athletic fielding unit');

  if (battingRating < 78) weaknesses.push('Light batting depth in the top/middle order');
  if (topBowlers.length < 5 && xi.length === 11) {
    weaknesses.push('Limited bowling depth (fewer than 5 specialists)');
  }
  if (avgDeathBowl < 78) weaknesses.push('Vulnerable in the death overs (16–20)');
  if (spinCount === 0 && xi.length === 11) weaknesses.push('No specialist spinner in the XI');
  if (paceCount < 2 && xi.length === 11) weaknesses.push('Thin pace bowling resources');

  return {
    overallRating,
    battingRating,
    bowlingRating,
    fieldingRating,
    strengths,
    weaknesses,
  };
}

export function evaluateAndApplyTrade(
  proposal: TradeProposal,
  teams: Record<FranchiseCode, AuctionTeamState>,
  playerMap: ReadonlyMap<string, Player>,
  mode: AuctionMode
): { accepted: boolean; reason: string; updatedTeams?: Record<FranchiseCode, AuctionTeamState> } {
  const rules = AUCTION_MODE_RULES[mode];
  const fromTeam = teams[proposal.fromFranchise];
  const toTeam = teams[proposal.toFranchise];

  if (!fromTeam || !toTeam || proposal.fromFranchise === proposal.toFranchise) {
    return { accepted: false, reason: 'Invalid franchises for trade.' };
  }

  const offeredEntry = fromTeam.roster.find((r) => r.playerId === proposal.offeredPlayerId);
  const requestedEntry = toTeam.roster.find((r) => r.playerId === proposal.requestedPlayerId);
  const offeredPlayer = playerMap.get(proposal.offeredPlayerId);
  const requestedPlayer = playerMap.get(proposal.requestedPlayerId);

  if (!offeredEntry || !requestedEntry || !offeredPlayer || !requestedPlayer) {
    return { accepted: false, reason: 'One or both players are not in the respective squads.' };
  }

  const newFromPurse = fromTeam.purseLakhs - proposal.cashAdjustmentLakhs;
  const newToPurse = toTeam.purseLakhs + proposal.cashAdjustmentLakhs;
  if (newFromPurse < 0 || newToPurse < 0) {
    return { accepted: false, reason: 'Insufficient purse for trade cash adjustment.' };
  }

  const countOS = (roster: AcquiredPlayer[]) =>
    roster.filter((r) => playerMap.get(r.playerId)?.isOverseas).length;

  const newFromRoster = [
    ...fromTeam.roster.filter((r) => r.playerId !== offeredPlayer.id),
    { ...requestedEntry, acquiredVia: 'trade' as const },
  ];
  const newToRoster = [
    ...toTeam.roster.filter((r) => r.playerId !== requestedPlayer.id),
    { ...offeredEntry, acquiredVia: 'trade' as const },
  ];

  if (countOS(newFromRoster) > rules.maxOverseasSquad) {
    return { accepted: false, reason: `${fromTeam.franchise} would exceed overseas squad limit.` };
  }
  if (countOS(newToRoster) > rules.maxOverseasSquad) {
    return { accepted: false, reason: `${toTeam.franchise} would exceed overseas squad limit.` };
  }

  return {
    accepted: true,
    reason: 'Trade accepted and processed.',
    updatedTeams: {
      ...teams,
      [proposal.fromFranchise]: {
        ...fromTeam,
        purseLakhs: newFromPurse,
        roster: newFromRoster,
      },
      [proposal.toFranchise]: {
        ...toTeam,
        purseLakhs: newToPurse,
        roster: newToRoster,
      },
    },
  };
}

/** Bot managers compare the complete receiving roster, role coverage, and cash before answering. */
export function evaluateBotTradeDecision(
  proposal: TradeProposal,
  teams: Record<FranchiseCode, AuctionTeamState>,
  playerMap: ReadonlyMap<string, Player>,
  mode: AuctionMode
): { accepted: boolean; reason: string; updatedTeams?: Record<FranchiseCode, AuctionTeamState> } {
  const legal = evaluateAndApplyTrade(proposal, teams, playerMap, mode);
  if (!legal.accepted || !legal.updatedTeams) return legal;
  const receivingTeam = teams[proposal.toFranchise];
  const originalRoster = receivingTeam.roster.map((item) => playerMap.get(item.playerId)).filter((p): p is Player => Boolean(p));
  const revisedRoster = legal.updatedTeams[proposal.toFranchise].roster.map((item) => playerMap.get(item.playerId)).filter((p): p is Player => Boolean(p));
  const rules = AUCTION_MODE_RULES[mode];
  const minBowlers = Math.ceil(rules.matchOvers / rules.maxOversPerBowler);
  const rosterValue = (players: Player[]) => {
    const batters = [...players].sort((a, b) => b.derivedRatings.batting - a.derivedRatings.batting).slice(0, Math.min(6, players.length));
    const bowlers = players.filter(isViableBowler).sort((a, b) => b.derivedRatings.bowling - a.derivedRatings.bowling).slice(0, 5);
    const batting = batters.reduce((sum, player) => sum + player.derivedRatings.batting, 0) / Math.max(1, batters.length);
    const bowling = bowlers.reduce((sum, player) => sum + player.derivedRatings.bowling, 0) / Math.max(1, bowlers.length);
    const fielding = players.reduce((sum, player) => sum + player.derivedRatings.fielding, 0) / Math.max(1, players.length);
    const keeperCoverage = players.some((player) => player.isWicketkeeper) ? 2.5 : 0;
    const bowlingCoverage = Math.min(minBowlers, bowlers.length) * 0.65;
    return batting * 0.48 + bowling * 0.44 + fielding * 0.08 + keeperCoverage + bowlingCoverage;
  };
  const ratingChange = rosterValue(revisedRoster) - rosterValue(originalRoster) + proposal.cashAdjustmentLakhs / 150;
  const roundedChange = Math.round(ratingChange * 10) / 10;
  if (ratingChange < -0.75) {
    return { accepted: false, reason: `Bot manager declined: this offer weakens their squad balance by about ${Math.abs(roundedChange)} points after cash and role coverage.` };
  }
  return { ...legal, reason: `Bot manager accepted: the player swap, squad balance, and ₹${(proposal.cashAdjustmentLakhs / 100).toFixed(2)} Cr cash adjustment are reasonable (${roundedChange >= 0 ? '+' : ''}${roundedChange} squad points).` };
}
