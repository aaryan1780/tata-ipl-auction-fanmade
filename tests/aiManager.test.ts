import { autoBuildSquadLineup, validateSquadLineup } from '../src/shared/squadValidator.js';
import { describe, expect, it } from 'vitest';
import modernPlayersJson from '../data/players-2023-2025.json';
import legendsPlayersJson from '../data/legends.json';
import { createAuctionState, getOverseasCount } from '../src/shared/auctionEngine.js';
import { computeAIMaxBidLakhs, simulateFullAuction } from '../src/shared/aiManager.js';
import { AUCTION_MODE_RULES, FRANCHISES } from '../src/shared/constants.js';
import { SeededRNG } from '../src/shared/rng.js';
import type { Player } from '../src/shared/types.js';

const modernPlayers = modernPlayersJson as Player[];
const legendPlayers = legendsPlayersJson as Player[];
const allPlayers = [...modernPlayers, ...legendPlayers];
const playerMap = new Map(allPlayers.map((p) => [p.id, p]));

describe('aiManager', () => {
  it('changes bot valuations with the selected difficulty', () => {
    const state = createAuctionState({ mode: 'mega', timerSeconds: 10, seed: 42 }, {}, modernPlayers);
    const player = modernPlayers.find(p => p.derivedRatings.overall >= 90)!;
    state.currentPlayerId = player.id;
    const values = (['easy', 'medium', 'hard', 'legendary'] as const).map(botDifficulty =>
      computeAIMaxBidLakhs({ ...state, config: { ...state.config, botDifficulty } }, 'MI', player, playerMap, new SeededRNG(99)));
    expect(values[0]).toBeLessThan(values[1]);
    expect(new Set(values).size).toBeGreaterThan(2);
  });

  it('differentiates valuations by AI personality', () => {
    const state = createAuctionState(
      { mode: 'mega', timerSeconds: 10, seed: 2025 },
      {
        MI: { franchise: 'MI', managerName: 'Aggro', isAI: true, aiPersonality: 'aggressive' },
        CSK: { franchise: 'CSK', managerName: 'Budget', isAI: true, aiPersonality: 'budget' },
      },
      modernPlayers
    );
    const star = modernPlayers.find((p) => p.derivedRatings.overall >= 90)!;
    state.currentPlayerId = star.id;
    const aggVal = computeAIMaxBidLakhs(state, 'MI', star, playerMap, new SeededRNG(99));
    const budVal = computeAIMaxBidLakhs(state, 'CSK', star, playerMap, new SeededRNG(99));
    expect(aggVal).toBeGreaterThan(budVal);
  });

  it('completes a full Mega Auction with legal squads, purses, and overseas limits', () => {
    const initial = createAuctionState({ mode: 'mega', timerSeconds: 10, seed: 777 }, {}, modernPlayers);
    const completed = simulateFullAuction(initial, modernPlayers, playerMap, new SeededRNG(777));

    expect(completed.phase).toBe('completed');
    const rules = AUCTION_MODE_RULES.mega;

    for (const f of FRANCHISES) {
      const team = completed.teams[f.code];
      expect(team.purseLakhs).toBeGreaterThanOrEqual(0);
      expect(team.roster.length).toBeGreaterThanOrEqual(rules.minSquad);
      expect(team.roster.length).toBeLessThanOrEqual(rules.maxSquad);
      expect(getOverseasCount(team, playerMap)).toBeLessThanOrEqual(rules.maxOverseasSquad);
      const lineup = autoBuildSquadLineup(f.code, team.roster, playerMap, 'mega');
      expect(validateSquadLineup(lineup, team.roster, playerMap, 'mega').errors).toEqual([]);
    }
  });

  it('completes Sprint 5 and All-Time Legends auctions with exact squad counts', () => {
    const sprintInit = createAuctionState(
      { mode: 'sprint5', timerSeconds: 8, seed: 303 },
      {},
      modernPlayers
    );
    const sprintDone = simulateFullAuction(sprintInit, modernPlayers, playerMap, new SeededRNG(303));
    for (const f of FRANCHISES) {
      expect(sprintDone.teams[f.code].roster).toHaveLength(5);
      expect(getOverseasCount(sprintDone.teams[f.code], playerMap)).toBeLessThanOrEqual(2);
      const lineup = autoBuildSquadLineup(f.code, sprintDone.teams[f.code].roster, playerMap, 'sprint5');
      expect(validateSquadLineup(lineup, sprintDone.teams[f.code].roster, playerMap, 'sprint5').errors).toEqual([]);
    }

    const legInit = createAuctionState(
      { mode: 'legends', timerSeconds: 10, seed: 404 },
      {},
      legendPlayers
    );
    const legDone = simulateFullAuction(legInit, legendPlayers, playerMap, new SeededRNG(404));
    for (const f of FRANCHISES) {
      expect(legDone.teams[f.code].roster).toHaveLength(11);
      expect(getOverseasCount(legDone.teams[f.code], playerMap)).toBeLessThanOrEqual(4);
      const lineup = autoBuildSquadLineup(f.code, legDone.teams[f.code].roster, playerMap, 'legends');
      expect(validateSquadLineup(lineup, legDone.teams[f.code].roster, playerMap, 'legends').errors).toEqual([]);
    }
  });
});
