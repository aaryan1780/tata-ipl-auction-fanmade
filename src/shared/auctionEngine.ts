import { minimumLineupAdditions } from './lineupEligibility.js';
import { isViableBowler } from './squadValidator.js';
import { normalizeBidTimer } from './bidTimer.js';
import {
  AUCTION_MODE_RULES,
  BID_INCREMENT_HIGH_LAKHS,
  BID_INCREMENT_LOW_LAKHS,
  BID_THRESHOLD_LAKHS,
  FRANCHISES,
  MIN_PLAYER_RESERVE_LAKHS,
} from './constants.js';
import { buildAuctionPool } from './playerDb.js';
import { SeededRNG } from './rng.js';
import type {
  AIPersonality,
  AuctionConfig,
  AuctionState,
  AuctionTeamState,
  BidEntry,
  FranchiseCode,
  Player,
} from './types.js';

const AI_PERSONALITIES: AIPersonality[] = [
  'aggressive',
  'budget',
  'balanced',
  'batting',
  'bowling',
  'youth',
];

export interface TeamInitInput {
  franchise: FranchiseCode;
  managerName: string;
  isAI: boolean;
  aiPersonality?: AIPersonality;
  isConnected?: boolean;
  isReady?: boolean;
}

export function getOverseasCount(
  team: AuctionTeamState,
  playerMap: ReadonlyMap<string, Player>
): number {
  let count = 0;
  for (const item of team.roster) {
    if (playerMap.get(item.playerId)?.isOverseas) {
      count++;
    }
  }
  return count;
}

export function getNextBidLakhs(
  currentBidLakhs: number,
  highestBidder: FranchiseCode | null,
  playerBasePriceLakhs: number
): number {
  if (highestBidder === null || currentBidLakhs === 0) {
    return playerBasePriceLakhs;
  }
  const inc =
    currentBidLakhs < BID_THRESHOLD_LAKHS
      ? BID_INCREMENT_LOW_LAKHS
      : BID_INCREMENT_HIGH_LAKHS;
  return currentBidLakhs + inc;
}

export function getMaxAllowableBidLakhs(
  team: AuctionTeamState,
  mode: AuctionConfig['mode']
): number {
  const rules = AUCTION_MODE_RULES[mode];
  const slotsLeftAfterThis = Math.max(0, rules.minSquad - (team.roster.length + 1));
  const reserve = slotsLeftAfterThis * rules.minReservePerSlotLakhs;
  return Math.max(0, team.purseLakhs - reserve);
}

export function canTeamBid(
  state: AuctionState,
  franchise: FranchiseCode,
  player: Player,
  playerMap: ReadonlyMap<string, Player>
): { allowed: boolean; reason?: string; nextBidLakhs: number } {
  const rules = AUCTION_MODE_RULES[state.config.mode];
  const team = state.teams[franchise];
  const nextBidLakhs = getNextBidLakhs(
    state.currentBidLakhs,
    state.highestBidder,
    player.basePriceLakhs
  );

  if (state.phase !== 'bidding') {
    return { allowed: false, reason: 'Bidding is not active for this lot', nextBidLakhs };
  }
  if (state.isPaused) {
    return { allowed: false, reason: 'Auction is paused', nextBidLakhs };
  }
  if (state.currentPlayerId !== player.id) {
    return { allowed: false, reason: 'Active player mismatch', nextBidLakhs };
  }
  if (state.highestBidder === franchise) {
    return { allowed: false, reason: 'You already hold the highest bid', nextBidLakhs };
  }
  if (team.isExcluded) return { allowed: false, reason: 'Franchise excluded by host', nextBidLakhs };
  if (team.isVacant) {
    return { allowed: false, reason: 'This franchise is waiting for a manager', nextBidLakhs };
  }
  if (team.roster.length >= rules.maxSquad) {
    return {
      allowed: false,
      reason: `Squad full (${rules.maxSquad} players max)`,
      nextBidLakhs,
    };
  }
  if (player.isOverseas && getOverseasCount(team, playerMap) >= rules.maxOverseasSquad) {
    return {
      allowed: false,
      reason: `Overseas quota full (${rules.maxOverseasSquad} max)`,
      nextBidLakhs,
    };
  }
  if (nextBidLakhs > team.purseLakhs) {
    return { allowed: false, reason: 'Insufficient purse', nextBidLakhs };
  }
  const maxAllowed = getMaxAllowableBidLakhs(team, state.config.mode);
  if (nextBidLakhs > maxAllowed) {
    return {
      allowed: false,
      reason: `Must reserve funds for minimum squad (${rules.minSquad} players)`,
      nextBidLakhs,
    };
  }

  const remainingSlots = rules.maxSquad - team.roster.length - 1;
  if (remainingSlots < rules.playingXISize) {
    const roster = team.roster.map(r => playerMap.get(r.playerId)).filter((p): p is Player => Boolean(p));
    if (minimumLineupAdditions([...roster, player], state.config.mode) > remainingSlots) {
      return { allowed: false, reason: 'Keep enough squad slots for a legal playing lineup', nextBidLakhs };
    }
  }

  return { allowed: true, nextBidLakhs };
}

export function createAuctionState(
  config: AuctionConfig,
  teamInputs: Partial<Record<FranchiseCode, TeamInitInput>>,
  allPlayers: readonly Player[]
): AuctionState {
  const rules = AUCTION_MODE_RULES[config.mode];
  const rng = new SeededRNG(config.seed);

  const clampedTimer = normalizeBidTimer(config.timerSeconds);
  const cleanConfig: AuctionConfig = { ...config, timerSeconds: clampedTimer, botDifficulty: config.botDifficulty ?? 'medium' };

  // Build ordered pool and shuffle within each auctionSet for realistic unpredictability
  const ordered = buildAuctionPool(allPlayers, config.mode);
  const groupedBySet = new Map<string, Player[]>();
  for (const p of ordered) {
    const arr = groupedBySet.get(p.auctionSet) ?? [];
    arr.push(p);
    groupedBySet.set(p.auctionSet, arr);
  }
  const playerOrder: string[] = [];
  for (const group of groupedBySet.values()) {
    const shuffled = rng.shuffle(group);
    for (const p of shuffled) {
      playerOrder.push(p.id);
    }
  }

  const teams = {} as Record<FranchiseCode, AuctionTeamState>;
  FRANCHISES.forEach((f, idx) => {
    const input = teamInputs[f.code];
    const isAI = input ? input.isAI : true;
    teams[f.code] = {
      franchise: f.code,
      managerName: input?.managerName ?? `${f.shortName} Director`,
      isAI,
      aiPersonality: isAI
        ? input?.aiPersonality ?? AI_PERSONALITIES[(idx + (config.seed % 6)) % AI_PERSONALITIES.length]
        : undefined,
      isConnected: input?.isConnected ?? true,
      isReady: input?.isReady ?? true,
      purseLakhs: rules.purseLakhs,
      roster: [],
      recallsUsed: 0,
      passedCurrentPlayer: false,
    };
  });

  const firstPlayerId = playerOrder[0] ?? null;

  return {
    config: cleanConfig,
    phase: firstPlayerId ? 'bidding' : 'completed',
    teams,
    playerOrder,
    currentIndex: 0,
    currentPlayerId: firstPlayerId,
    currentBidLakhs: 0,
    highestBidder: null,
    countdownRemaining: clampedTimer,
    isPaused: false,
    bidHistory: [],
    unsoldIds: [],
    soldPlayerIds: [],
    recallQueue: [],
    recallTurnIndex: 0,
    lastResolution: null,
    resolutions: [],
  };
}

export function placeBid(
  state: AuctionState,
  franchise: FranchiseCode,
  player: Player,
  playerMap: ReadonlyMap<string, Player>,
  timestamp: number = Date.now()
): { state: AuctionState; accepted: boolean; reason?: string; bidAmountLakhs?: number } {
  const check = canTeamBid(state, franchise, player, playerMap);
  if (!check.allowed) {
    return { state, accepted: false, reason: check.reason };
  }

  const team = state.teams[franchise];
  const entry: BidEntry = {
    id: `${player.id}_${franchise}_${check.nextBidLakhs}_${timestamp}`,
    playerId: player.id,
    playerName: player.name,
    franchise,
    amountLakhs: check.nextBidLakhs,
    timestamp,
    isAI: team.isAI,
  };

  const nextTeams = { ...state.teams };
  for (const code of Object.keys(nextTeams) as FranchiseCode[]) {
    if (code === franchise) {
      nextTeams[code] = { ...nextTeams[code], passedCurrentPlayer: false };
    }
  }

  return {
    accepted: true,
    bidAmountLakhs: check.nextBidLakhs,
    state: {
      ...state,
      teams: nextTeams,
      currentBidLakhs: check.nextBidLakhs,
      highestBidder: franchise,
      countdownRemaining: state.config.timerSeconds,
      bidHistory: [entry, ...state.bidHistory].slice(0, 120),
    },
  };
}

export function markTeamPassed(
  state: AuctionState,
  franchise: FranchiseCode
): AuctionState {
  if (state.phase !== 'bidding') return state;
  const team = state.teams[franchise];
  if (!team || team.passedCurrentPlayer) return state;

  return {
    ...state,
    teams: {
      ...state.teams,
      [franchise]: {
        ...team,
        passedCurrentPlayer: true,
      },
    },
  };
}

export function areAllEligibleTeamsPassed(
  state: AuctionState,
  player: Player,
  playerMap: ReadonlyMap<string, Player>
): boolean {
  for (const f of FRANCHISES) {
    const team = state.teams[f.code];
    if (state.highestBidder === f.code) continue;
    if (team.passedCurrentPlayer) continue;
    const check = canTeamBid(state, f.code, player, playerMap);
    if (check.allowed) {
      return false;
    }
  }
  return true;
}

export function resolveCurrentLot(
  state: AuctionState,
  player: Player,
  timestamp: number = Date.now()
): AuctionState {
  if (state.phase !== 'bidding' || state.currentPlayerId !== player.id) {
    return state;
  }

  const winner = state.highestBidder;
  if (winner) {
    const price = state.currentBidLakhs;
    const winnerTeam = state.teams[winner];
    const updatedWinner: AuctionTeamState = {
      ...winnerTeam,
      purseLakhs: Math.max(0, winnerTeam.purseLakhs - price),
      roster: [
        ...winnerTeam.roster,
        {
          playerId: player.id,
          purchasePriceLakhs: price,
          acquiredVia: state.unsoldIds.includes(player.id) ? 'recall' : 'auction',
          setCategory: player.auctionSet,
        },
      ],
    };

    const resolution: NonNullable<AuctionState['lastResolution']> = {
      playerId: player.id, playerName: player.name, status: 'sold', winningTeam: winner, priceLakhs: price, timestamp,
    };
    return {
      ...state,
      phase: 'sold_reveal',
      countdownRemaining: 0,
      teams: {
        ...state.teams,
        [winner]: updatedWinner,
      },
      soldPlayerIds: [...state.soldPlayerIds, player.id],
      unsoldIds: state.unsoldIds.filter((id) => id !== player.id),
      lastResolution: resolution,
      resolutions: [...(state.resolutions ?? (state.lastResolution ? [state.lastResolution] : [])), resolution],
    };
  }

  const alreadyUnsold = state.unsoldIds.includes(player.id);
  const resolution: NonNullable<AuctionState['lastResolution']> = {
    playerId: player.id, playerName: player.name, status: 'unsold', winningTeam: null, priceLakhs: 0, timestamp,
  };
  return {
    ...state,
    phase: 'unsold_reveal',
    countdownRemaining: 0,
    unsoldIds: alreadyUnsold ? state.unsoldIds : [...state.unsoldIds, player.id],
    lastResolution: resolution,
    resolutions: [...(state.resolutions ?? (state.lastResolution ? [state.lastResolution] : [])), resolution],
  };
}

export function tickAuctionCountdown(
  state: AuctionState,
  deltaSeconds: number,
  currentPlayer: Player | null
): AuctionState {
  if (state.phase !== 'bidding' || state.isPaused || !currentPlayer) {
    return state;
  }
  const nextRemaining = Math.max(0, state.countdownRemaining - deltaSeconds);
  if (nextRemaining <= 0) {
    return resolveCurrentLot(state, currentPlayer);
  }
  return {
    ...state,
    countdownRemaining: nextRemaining,
  };
}

export function allTeamsFull(state: AuctionState): boolean {
  const rules = AUCTION_MODE_RULES[state.config.mode];
  return FRANCHISES.every((f) => state.teams[f.code].isExcluded || state.teams[f.code].roster.length >= rules.maxSquad);
}

export function anyTeamNeedsMinimum(state: AuctionState): boolean {
  const rules = AUCTION_MODE_RULES[state.config.mode];
  return FRANCHISES.some((f) => !state.teams[f.code].isExcluded && state.teams[f.code].roster.length < rules.minSquad);
}

export function advanceToNextLot(state: AuctionState): AuctionState {
  if (state.phase !== 'sold_reveal' && state.phase !== 'unsold_reveal') {
    return state;
  }

  const resetTeams = { ...state.teams };
  for (const code of Object.keys(resetTeams) as FranchiseCode[]) {
    resetTeams[code] = { ...resetTeams[code], passedCurrentPlayer: false };
  }

  // If recalling from recallQueue, pop next recall or return to recall_selection
  if (state.recallQueue.length > 0) {
    const nextRecallId = state.recallQueue[0];
    return {
      ...state,
      teams: resetTeams,
      phase: 'bidding',
      currentPlayerId: nextRecallId,
      currentBidLakhs: 0,
      highestBidder: null,
      countdownRemaining: state.config.timerSeconds,
      recallQueue: state.recallQueue.slice(1),
    };
  }

  // If we already finished main playerOrder (currentIndex >= playerOrder.length)
  const nextIndex = state.currentIndex + 1;
  if (nextIndex >= state.playerOrder.length || allTeamsFull(state)) {
    const rules = AUCTION_MODE_RULES[state.config.mode];
    const hasRecallableUnsold = state.unsoldIds.length > 0;
    const anyRecallsLeft = FRANCHISES.some(
      (f) =>
        !resetTeams[f.code].isExcluded && resetTeams[f.code].recallsUsed < rules.maxRecallsPerTeam &&
        resetTeams[f.code].roster.length < rules.maxSquad
    );

    if (hasRecallableUnsold && anyRecallsLeft) {
      return {
        ...state,
        teams: resetTeams,
        phase: 'recall_selection',
        currentIndex: nextIndex,
        currentPlayerId: null,
        currentBidLakhs: 0,
        highestBidder: null,
        countdownRemaining: 0,
      };
    }

    return {
      ...state,
      teams: resetTeams,
      phase: 'completed',
      currentIndex: nextIndex,
      currentPlayerId: null,
      currentBidLakhs: 0,
      highestBidder: null,
      countdownRemaining: 0,
    };
  }

  return {
    ...state,
    teams: resetTeams,
    phase: 'bidding',
    currentIndex: nextIndex,
    currentPlayerId: state.playerOrder[nextIndex],
    currentBidLakhs: 0,
    highestBidder: null,
    countdownRemaining: state.config.timerSeconds,
  };
}

export function recallUnsoldPlayer(
  state: AuctionState,
  franchise: FranchiseCode,
  playerId: string
): { state: AuctionState; accepted: boolean; reason?: string } {
  const rules = AUCTION_MODE_RULES[state.config.mode];
  const team = state.teams[franchise];

  if (state.phase !== 'recall_selection') {
    return { state, accepted: false, reason: 'Recalls are only available in the recall phase' };
  }
  if (team.recallsUsed >= rules.maxRecallsPerTeam) {
    return {
      state,
      accepted: false,
      reason: `Maximum ${rules.maxRecallsPerTeam} recalls already used`,
    };
  }
  if (team.roster.length >= rules.maxSquad) {
    return { state, accepted: false, reason: 'Squad is already full' };
  }
  if (!state.unsoldIds.includes(playerId)) {
    return { state, accepted: false, reason: 'Player is not in unsold pool' };
  }

  const resetTeams = { ...state.teams };
  for (const code of Object.keys(resetTeams) as FranchiseCode[]) {
    resetTeams[code] = { ...resetTeams[code], passedCurrentPlayer: false };
  }
  resetTeams[franchise] = {
    ...resetTeams[franchise],
    recallsUsed: resetTeams[franchise].recallsUsed + 1,
  };

  return {
    accepted: true,
    state: {
      ...state,
      teams: resetTeams,
      phase: 'bidding',
      currentIndex: state.playerOrder.length,
      currentPlayerId: playerId,
      currentBidLakhs: 0,
      highestBidder: null,
      countdownRemaining: state.config.timerSeconds,
    },
  };
}

/**
 * Completes the auction after recall selection, safely filling any AI or short team
 * below minSquad from remaining unsold/available domestic players at base price
 * so every franchise is tournament-ready.
 */
export function finishAuctionAndEnsureLegalSquads(
  state: AuctionState,
  allPlayers: readonly Player[],
  playerMap: ReadonlyMap<string, Player>
): AuctionState {
  const rules = AUCTION_MODE_RULES[state.config.mode];
  const soldSet = new Set(state.soldPlayerIds);
  const auctionPool = new Set(state.playerOrder);
  const teams = { ...state.teams };

  const rng = new SeededRNG(state.config.seed ^ 0x51a7);
  const availablePool = rng.shuffle(allPlayers.filter(p =>
    !soldSet.has(p.id) && auctionPool.has(p.id) &&
    p.pool === (state.config.mode === 'legends' ? 'legends' : 'modern')
  ));
  const active = FRANCHISES.filter(f => !teams[f.code].isExcluded);
  // Allocate one player per team per pass, so early teams cannot exhaust
  // the wicketkeepers and bowlers before the other teams are considered.
  for (let pass = 0; pass < rules.maxSquad; pass++) {
    let changed = false;
    for (const f of rng.shuffle(active)) {
      const team = teams[f.code];
      const roster = team.roster.map(r => playerMap.get(r.playerId)).filter((p): p is Player => Boolean(p));
      const needed = minimumLineupAdditions(roster, state.config.mode);
      if (team.roster.length >= rules.minSquad && needed === 0) continue;
      if (team.roster.length >= rules.maxSquad) continue;
      const osCount = getOverseasCount(team, playerMap);
      const bowlers = roster.filter(isViableBowler).length;
      const hasKeeper = roster.some(p => p.isWicketkeeper);
      const domestic = roster.filter(p => !p.isOverseas).length;
      const minBowlers = Math.ceil(rules.matchOvers / rules.maxOversPerBowler);
      const candidates = availablePool.filter(p => {
        if (soldSet.has(p.id) || (p.isOverseas && osCount >= rules.maxOverseasSquad)) return false;
        const reserve = Math.max(0, rules.minSquad - team.roster.length - 1) * MIN_PLAYER_RESERVE_LAKHS;
        return p.basePriceLakhs <= team.purseLakhs - reserve;
      }).map(p => ({
        player: p,
        score: (!hasKeeper && p.isWicketkeeper ? 8 : 0) +
          (bowlers < minBowlers && isViableBowler(p) ? 6 : 0) +
          (!p.isOverseas && domestic < rules.playingXISize ? 2 : 0) +
          rng.next() * 2 - p.basePriceLakhs / 10000
      })).sort((a, b) => b.score - a.score);
      const picked = candidates.find(({ player }) =>
        minimumLineupAdditions([...roster, player], state.config.mode) <= rules.maxSquad - team.roster.length - 1
      )?.player;
      if (!picked) continue;
      soldSet.add(picked.id);
      teams[f.code] = { ...team, purseLakhs: team.purseLakhs - picked.basePriceLakhs,
        roster: [...team.roster, { playerId: picked.id, purchasePriceLakhs: picked.basePriceLakhs,
          acquiredVia: 'recall', setCategory: picked.auctionSet }] };
      changed = true;
    }
    if (!changed) break;
  }

  return {
    ...state,
    phase: 'completed',
    teams,
    soldPlayerIds: Array.from(soldSet),
    unsoldIds: state.unsoldIds.filter((id) => !soldSet.has(id)),
    currentPlayerId: null,
    currentBidLakhs: 0,
    highestBidder: null,
    countdownRemaining: 0,
  };
}
