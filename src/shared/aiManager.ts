import {
  AUCTION_MODE_RULES,
  FRANCHISES,
} from './constants.js';
import {
  advanceToNextLot,
  canTeamBid,
  finishAuctionAndEnsureLegalSquads,
  getMaxAllowableBidLakhs,
  getNextBidLakhs,
  getOverseasCount,
  markTeamPassed,
  placeBid,
  recallUnsoldPlayer,
  resolveCurrentLot,
} from './auctionEngine.js';
import { SeededRNG } from './rng.js';
import type {
  AIPersonality,
  AuctionState,
  FranchiseCode,
  Player,
} from './types.js';

interface SquadComposition {
  total: number;
  overseas: number;
  wicketkeepers: number;
  batters: number;
  allRounders: number;
  pacers: number;
  spinners: number;
}

export function analyzeTeamComposition(
  state: AuctionState,
  franchise: FranchiseCode,
  playerMap: ReadonlyMap<string, Player>
): SquadComposition {
  const team = state.teams[franchise];
  const comp: SquadComposition = {
    total: team.roster.length,
    overseas: 0,
    wicketkeepers: 0,
    batters: 0,
    allRounders: 0,
    pacers: 0,
    spinners: 0,
  };

  for (const item of team.roster) {
    const p = playerMap.get(item.playerId);
    if (!p) continue;
    if (p.isOverseas) comp.overseas++;
    if (p.isWicketkeeper) comp.wicketkeepers++;
    if (p.role.includes('all-rounder')) comp.allRounders++;
    else if (p.role === 'Opening batter' || p.role === 'Middle-order batter' || p.role === 'Finisher') {
      comp.batters++;
    } else if (p.bowlingCategory === 'pace') {
      comp.pacers++;
    } else if (p.bowlingCategory === 'spin') {
      comp.spinners++;
    }
  }

  return comp;
}

/**
 * Estimates an AI franchise's maximum willingness-to-pay (in Lakhs) for the current player,
 * factoring in quality, form, personality, squad needs, purse budget per remaining slot,
 * overseas scarcity, and rivalry.
 */
export function computeAIMaxBidLakhs(
  state: AuctionState,
  franchise: FranchiseCode,
  player: Player,
  playerMap: ReadonlyMap<string, Player>,
  rng: SeededRNG
): number {
  const rules = AUCTION_MODE_RULES[state.config.mode];
  const team = state.teams[franchise];
  const personality: AIPersonality = team.aiPersonality ?? 'balanced';

  const check = canTeamBid(state, franchise, player, playerMap);
  if (!check.allowed) return 0;

  const comp = analyzeTeamComposition(state, franchise, playerMap);
  const overall = player.derivedRatings.overall;
  const formMod = player.derivedRatings.formModifier;

  // Base intrinsic market value in Lakhs from overall rating & mode purse scale
  const purseScale = rules.purseLakhs / 12000; // 1.0 for Mega, 0.75 for Legends, 0.5 for Sprint5
  let marketValueLakhs = 30;
  if (overall >= 92) marketValueLakhs = 1650;
  else if (overall >= 89) marketValueLakhs = 1250;
  else if (overall >= 86) marketValueLakhs = 920;
  else if (overall >= 83) marketValueLakhs = 640;
  else if (overall >= 80) marketValueLakhs = 420;
  else if (overall >= 77) marketValueLakhs = 240;
  else if (overall >= 74) marketValueLakhs = 120;
  else marketValueLakhs = 50;

  marketValueLakhs *= purseScale * formMod;

  // Personality adjustments
  switch (personality) {
    case 'aggressive':
      marketValueLakhs *= overall >= 85 ? 1.24 : 0.95;
      break;
    case 'budget':
      marketValueLakhs *= 0.84;
      break;
    case 'balanced':
      marketValueLakhs *= 1.0;
      break;
    case 'batting':
      if (player.derivedRatings.batting >= 80 || player.isWicketkeeper) {
        marketValueLakhs *= 1.18;
      } else if (player.derivedRatings.bowling >= 80 && player.derivedRatings.batting < 50) {
        marketValueLakhs *= 0.85;
      }
      break;
    case 'bowling':
      if (player.derivedRatings.bowling >= 80) {
        marketValueLakhs *= 1.18;
      } else if (player.derivedRatings.batting >= 80 && player.derivedRatings.bowling < 40) {
        marketValueLakhs *= 0.88;
      }
      break;
    case 'youth':
      if ((player.age !== null && player.age <= 25) || !player.isCapped) {
        marketValueLakhs *= 1.25;
      } else if (player.age !== null && player.age >= 35) {
        marketValueLakhs *= 0.82;
      }
      break;
  }

  // Team positional needs multiplier
  let needFactor = 1.0;
  const targetWKs = state.config.mode === 'sprint5' ? 1 : 2;
  const targetBowlers = state.config.mode === 'sprint5' ? 3 : 6;
  const targetBatters = state.config.mode === 'sprint5' ? 3 : 6;

  if (player.isWicketkeeper && comp.wicketkeepers < targetWKs) {
    needFactor += comp.wicketkeepers === 0 ? 0.35 : 0.15;
  } else if (player.isWicketkeeper && comp.wicketkeepers >= targetWKs + 1) {
    needFactor -= 0.4;
  }

  if (
    (player.bowlingCategory === 'pace' || player.bowlingCategory === 'spin') &&
    comp.pacers + comp.spinners + comp.allRounders < targetBowlers
  ) {
    needFactor += 0.2;
  }
  if (player.bowlingCategory === 'spin' && comp.spinners === 0 && state.config.mode !== 'sprint5') {
    needFactor += 0.18;
  }
  if (player.role === 'Death bowler' && comp.pacers < 3) {
    needFactor += 0.18;
  }
  if (
    (player.role === 'Opening batter' || player.role === 'Middle-order batter' || player.role === 'Finisher') &&
    comp.batters < targetBatters
  ) {
    needFactor += 0.14;
  }

  // Overseas slot scarcity penalty
  if (player.isOverseas) {
    const osRemaining = rules.maxOverseasSquad - getOverseasCount(team, playerMap);
    if (osRemaining <= 1 && overall < 86) {
      needFactor *= 0.55;
    }
  }

  const difficulty = state.config.botDifficulty ?? 'medium';
  // Easier managers give less weight to squad gaps. Experienced managers value scarcity.
  if (difficulty === 'easy') needFactor = 1 + (needFactor - 1) * 0.35;
  if (difficulty === 'hard') needFactor = 1 + (needFactor - 1) * 1.35;
  if (difficulty === 'legendary') {
    needFactor = 1 + (needFactor - 1) * 1.65;
    if (overall >= 86 && !player.isOverseas) needFactor += 0.08;
  }

  // Purse pacing: avoid blowing entire purse early when many slots remain
  const slotsNeededForMin = Math.max(1, rules.minSquad - team.roster.length);
  const maxLegalBid = getMaxAllowableBidLakhs(team, state.config.mode);
  const avgPursePerMinSlot = team.purseLakhs / slotsNeededForMin;

  // Allow splurging up to ~3.2x average slot budget for marquee stars, much tighter for average players
  const splurgeCapFactor =
    overall >= 90 ? 3.5 : overall >= 85 ? 2.6 : overall >= 80 ? 1.85 : 1.25;
  const pacedCap = Math.max(
    player.basePriceLakhs,
    avgPursePerMinSlot * splurgeCapFactor
  );

  // Rival competition jitter (+/- 12%) using deterministic seed
  const jitter = difficulty === 'easy' ? 0.72 + rng.next() * 0.50
    : difficulty === 'hard' ? 0.95 + rng.next() * 0.10
    : difficulty === 'legendary' ? 0.98 + rng.next() * 0.04
    : 0.88 + rng.next() * 0.24;
  const valueScale = difficulty === 'easy' ? 0.75 : difficulty === 'hard' ? 1.04 : difficulty === 'legendary' ? 1.07 : 1;
  const rawMax = Math.round(marketValueLakhs * needFactor * jitter * valueScale);

  // Never bid above max legal bid or paced cap (unless close to full minimum squad)
  const effectiveCap =
    team.roster.length >= rules.minSquad - 2
      ? maxLegalBid
      : Math.min(maxLegalBid, Math.round(pacedCap));

  const finalMax = Math.min(rawMax, effectiveCap);

  // Must at least cover base price to express interest
  if (finalMax < player.basePriceLakhs) return 0;

  // Round to nearest 20L/25L cleanly
  return Math.max(player.basePriceLakhs, Math.floor(finalMax / 5) * 5);
}

export interface AIBidCandidate {
  franchise: FranchiseCode;
  maxBidLakhs: number;
  nextBidLakhs: number;
}

/**
 * Selects one eligible AI manager willing to bid on the current lot.
 * Used both for timed live ticks and instant solo simulation.
 */
export function pickNextAIBidder(
  state: AuctionState,
  player: Player,
  playerMap: ReadonlyMap<string, Player>,
  rng: SeededRNG
): AIBidCandidate | null {
  if (state.phase !== 'bidding' || state.isPaused) return null;

  const nextBidLakhs = getNextBidLakhs(
    state.currentBidLakhs,
    state.highestBidder,
    player.basePriceLakhs
  );

  const willing: AIBidCandidate[] = [];
  for (const f of FRANCHISES) {
    const team = state.teams[f.code];
    if (!team.isAI || team.isExcluded || team.isVacant || team.passedCurrentPlayer) continue;
    const check = canTeamBid(state, f.code, player, playerMap);
    if (!check.allowed) continue;

    // Derive stable per-lot valuation using a deterministic sub-seed from player + franchise
    const lotSeed =
      state.config.seed ^
      hashStr(`${player.id}:${f.code}:${state.config.mode}`);
    const lotRng = new SeededRNG(lotSeed);
    const maxBid = computeAIMaxBidLakhs(state, f.code, player, playerMap, lotRng);

    if (maxBid >= nextBidLakhs) {
      willing.push({
        franchise: f.code,
        maxBidLakhs: maxBid,
        nextBidLakhs,
      });
    }
  }

  if (willing.length === 0) return null;

  // Occasionally let the hungriest team step in first, with natural variation
  willing.sort((a, b) => b.maxBidLakhs - a.maxBidLakhs);
  const difficulty = state.config.botDifficulty ?? 'medium';
  const shortlistSize = difficulty === 'easy' ? 5 : difficulty === 'medium' ? 3 : difficulty === 'hard' ? 2 : 1;
  const topSubset = willing.slice(0, Math.min(shortlistSize, willing.length));
  return rng.pick(topSubset);
}

function hashStr(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Resolves the entire current lot quickly using AI managers (for Fast Forward / Solo Skip).
 * Respects any human bid already placed unless an AI outbids within its valuation,
 * or if skipHuman is true, lets AI resolve completely.
 */
export function fastForwardCurrentLot(
  initialState: AuctionState,
  player: Player,
  playerMap: ReadonlyMap<string, Player>,
  rng: SeededRNG
): AuctionState {
  let state = initialState;
  if (state.phase !== 'bidding') return state;

  let guard = 0;
  while (state.phase === 'bidding' && guard < 150) {
    guard++;
    const candidate = pickNextAIBidder(state, player, playerMap, rng);
    if (!candidate) {
      state = resolveCurrentLot(state, player);
      break;
    }
    const res = placeBid(state, candidate.franchise, player, playerMap);
    if (!res.accepted) {
      state = markTeamPassed(state, candidate.franchise);
    } else {
      state = res.state;
    }
  }

  if (state.phase === 'bidding') {
    state = resolveCurrentLot(state, player);
  }
  return state;
}

/**
 * Runs AI unsold player recalls for teams that still need players or wicketkeepers.
 */
export function pickAIRecallCandidate(
  state: AuctionState,
  playerMap: ReadonlyMap<string, Player>
): { franchise: FranchiseCode; playerId: string } | null {
  if (state.phase !== 'recall_selection' || state.unsoldIds.length === 0) {
    return null;
  }

  const rules = AUCTION_MODE_RULES[state.config.mode];
  for (const f of FRANCHISES) {
    const team = state.teams[f.code];
    if (!team.isAI || team.isExcluded || team.isVacant) continue;
    if (team.recallsUsed >= rules.maxRecallsPerTeam) continue;
    if (team.roster.length >= rules.maxSquad) continue;

    const comp = analyzeTeamComposition(state, f.code, playerMap);
    const needsPlayer = team.roster.length < rules.minSquad || comp.wicketkeepers === 0;
    if (!needsPlayer) continue;

    const osCount = getOverseasCount(team, playerMap);
    const maxAffordable = getMaxAllowableBidLakhs(team, state.config.mode);

    const candidates = state.unsoldIds
      .map((id) => playerMap.get(id))
      .filter((p): p is Player => Boolean(p))
      .filter((p) => {
        if (p.isOverseas && osCount >= rules.maxOverseasSquad) return false;
        if (p.basePriceLakhs > maxAffordable) return false;
        return true;
      })
      .sort((a, b) => {
        if (comp.wicketkeepers === 0) {
          if (a.isWicketkeeper && !b.isWicketkeeper) return -1;
          if (!a.isWicketkeeper && b.isWicketkeeper) return 1;
        }
        return b.derivedRatings.overall - a.derivedRatings.overall;
      });

    if (candidates.length > 0) {
      return { franchise: f.code, playerId: candidates[0].id };
    }
  }

  return null;
}

/**
 * Simulates all remaining lots + recalls cleanly so solo players can jump straight
 * to Squad Management or run full auction tests deterministically.
 */
export function simulateFullAuction(
  initialState: AuctionState,
  allPlayers: readonly Player[],
  playerMap: ReadonlyMap<string, Player>,
  rng: SeededRNG
): AuctionState {
  let state = initialState;
  let guard = 0;

  while (state.phase !== 'completed' && guard < 1500) {
    guard++;
    if (state.phase === 'bidding' && state.currentPlayerId) {
      const player = playerMap.get(state.currentPlayerId);
      if (!player) {
        state = { ...state, phase: 'completed' };
        break;
      }
      state = fastForwardCurrentLot(state, player, playerMap, rng);
    } else if (state.phase === 'sold_reveal' || state.phase === 'unsold_reveal') {
      state = advanceToNextLot(state);
    } else if (state.phase === 'recall_selection') {
      const recall = pickAIRecallCandidate(state, playerMap);
      if (recall) {
        const res = recallUnsoldPlayer(state, recall.franchise, recall.playerId);
        if (res.accepted) {
          state = res.state;
        } else {
          state = finishAuctionAndEnsureLegalSquads(state, allPlayers, playerMap);
        }
      } else {
        state = finishAuctionAndEnsureLegalSquads(state, allPlayers, playerMap);
      }
    }
  }

  return finishAuctionAndEnsureLegalSquads(state, allPlayers, playerMap);
}

/**
 * Optional helper for human player to reserve or auto-pick a safe budget check.
 */
export function getMinReserveLakhs(
  teamRosterLength: number,
  mode: AuctionState['config']['mode']
): number {
  const rules = AUCTION_MODE_RULES[mode];
  const slotsLeft = Math.max(0, rules.minSquad - teamRosterLength);
  return slotsLeft * rules.minReservePerSlotLakhs;
}
