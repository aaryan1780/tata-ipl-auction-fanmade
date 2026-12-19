import { describe, expect, it } from 'vitest';
import modernPlayersJson from '../data/players-2023-2025.json';
import {
  advanceToNextLot,
  canTeamBid,
  createAuctionState,
  getNextBidLakhs,
  placeBid,
  recallUnsoldPlayer,
  resolveCurrentLot,
  tickAuctionCountdown,
} from '../src/shared/auctionEngine.js';
import { AUCTION_MODE_RULES, MIN_PLAYER_RESERVE_LAKHS } from '../src/shared/constants.js';
import type { Player } from '../src/shared/types.js';

const players = modernPlayersJson as Player[];
const playerMap = new Map(players.map((p) => [p.id, p]));

describe('auctionEngine', () => {
  it('calculates exact bid increments below and above ₹5 Cr', () => {
    // First bid at base price
    expect(getNextBidLakhs(0, null, 200)).toBe(200);
    // Below 500 Lakhs (₹5 Cr): +20 L
    expect(getNextBidLakhs(200, 'MI', 200)).toBe(220);
    expect(getNextBidLakhs(480, 'CSK', 200)).toBe(500);
    // At or above 500 Lakhs (₹5 Cr): +25 L
    expect(getNextBidLakhs(500, 'MI', 200)).toBe(525);
    expect(getNextBidLakhs(1200, 'RCB', 200)).toBe(1225);
  });

  it('deducts winning bid from purse and resets countdown on valid bid', () => {
    let state = createAuctionState(
      { mode: 'mega', timerSeconds: 15, seed: 42 },
      { MI: { franchise: 'MI', managerName: 'User', isAI: false } },
      players
    );
    const active = playerMap.get(state.currentPlayerId!)!;
    const initialPurse = state.teams.MI.purseLakhs;

    state = tickAuctionCountdown(state, 5, active);
    expect(state.countdownRemaining).toBe(10);

    const bid1 = placeBid(state, 'MI', active, playerMap, 1000);
    expect(bid1.accepted).toBe(true);
    expect(bid1.state.currentBidLakhs).toBe(active.basePriceLakhs);
    expect(bid1.state.countdownRemaining).toBe(15); // reset after valid bid

    const resolved = tickAuctionCountdown(bid1.state, 15, active);
    expect(resolved.phase).toBe('sold_reveal');
    expect(resolved.teams.MI.purseLakhs).toBe(initialPurse - active.basePriceLakhs);
    expect(resolved.teams.MI.roster).toHaveLength(1);
    expect(resolved.teams.MI.roster[0].playerId).toBe(active.id);
  });

  it('marks player unsold when countdown expires with no valid bid', () => {
    const state = createAuctionState({ mode: 'mega', timerSeconds: 10, seed: 101 }, {}, players);
    const active = playerMap.get(state.currentPlayerId!)!;

    const expired = tickAuctionCountdown(state, 10, active);
    expect(expired.phase).toBe('unsold_reveal');
    expect(expired.lastResolution?.status).toBe('unsold');
    expect(expired.unsoldIds).toContain(active.id);
  });

  it('prevents overspending and reserves minimum funds for remaining squad slots', () => {
    const state = createAuctionState({ mode: 'mega', timerSeconds: 10, seed: 7 }, {}, players);
    const active = playerMap.get(state.currentPlayerId!)!;
    // Give MI almost exact reserve for 17 remaining slots (17 * 30L = 510L) + 100L
    const minReserve = (AUCTION_MODE_RULES.mega.minSquad - 1) * MIN_PLAYER_RESERVE_LAKHS;
    state.teams.MI.purseLakhs = minReserve + 100;
    state.currentBidLakhs = 120;
    state.highestBidder = 'CSK';

    const check = canTeamBid(state, 'MI', active, playerMap);
    expect(check.allowed).toBe(false);
    expect(check.reason).toContain('reserve');
  });

  it('enforces squad size and overseas player limits', () => {
    const state = createAuctionState({ mode: 'sprint5', timerSeconds: 10, seed: 11 }, {}, players);
    const overseasPlayer = players.find((p) => p.isOverseas && p.pool === 'modern')!;
    const domesticPlayer = players.find((p) => !p.isOverseas && p.pool === 'modern')!;

    // Fill MI with 2 overseas players (maxOverseasSquad = 2 in sprint5)
    const osIds = players.filter((p) => p.isOverseas && p.pool === 'modern').slice(0, 2);
    state.teams.MI.roster = osIds.map((p) => ({
      playerId: p.id,
      purchasePriceLakhs: 100,
      acquiredVia: 'auction',
      setCategory: p.auctionSet,
    }));

    state.currentPlayerId = overseasPlayer.id;
    const osCheck = canTeamBid(state, 'MI', overseasPlayer, playerMap);
    expect(osCheck.allowed).toBe(false);
    expect(osCheck.reason).toContain('Overseas');

    // Fill MI to 5 players (maxSquad = 5 in sprint5)
    const extraDom = players.filter((p) => !p.isOverseas && p.pool === 'modern').slice(0, 3);
    state.teams.MI.roster = [
      ...state.teams.MI.roster,
      ...extraDom.map((p) => ({
        playerId: p.id,
        purchasePriceLakhs: 100,
        acquiredVia: 'auction' as const,
        setCategory: p.auctionSet,
      })),
    ];
    state.currentPlayerId = domesticPlayer.id;
    const fullCheck = canTeamBid(state, 'MI', domesticPlayer, playerMap);
    expect(fullCheck.allowed).toBe(false);
    expect(fullCheck.reason).toContain('Squad full');
  });

  it('supports up to 3 unsold player recalls per franchise after main auction', () => {
    let state = createAuctionState({ mode: 'sprint5', timerSeconds: 10, seed: 19 }, {}, players);
    const unsoldPool = players.filter((p) => p.pool === 'modern').slice(0, 4);
    state.phase = 'recall_selection';
    state.currentPlayerId = null;
    state.unsoldIds = unsoldPool.map((p) => p.id);

    for (let i = 0; i < 3; i++) {
      const r = recallUnsoldPlayer(state, 'RCB', unsoldPool[i].id);
      expect(r.accepted).toBe(true);
      expect(r.state.phase).toBe('bidding');
      expect(r.state.currentPlayerId).toBe(unsoldPool[i].id);
      // Resolve as unsold and advance back to recall_selection
      state = resolveCurrentLot(r.state, unsoldPool[i]);
      state = advanceToNextLot(state);
    }

    const r4 = recallUnsoldPlayer(state, 'RCB', unsoldPool[3].id);
    expect(r4.accepted).toBe(false);
    expect(r4.reason).toContain('Maximum 3');
  });
});
