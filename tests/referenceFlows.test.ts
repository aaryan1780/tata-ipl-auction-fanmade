import { describe, expect, it } from 'vitest';
import modern from '../data/players-2023-2025.json';
import legends from '../data/legends.json';
import venues from '../data/venues.json';
import { buildAuctionPool } from '../src/shared/playerDb.js';
import { createAuctionState, resolveCurrentLot } from '../src/shared/auctionEngine.js';
import { createMatchState, simulateFullMatch, simulateSuperOvers } from '../src/shared/matchEngine.js';
import { autoBuildSquadLineup } from '../src/shared/squadValidator.js';
import { FRANCHISES } from '../src/shared/constants.js';
import type { FranchiseCode, Player, SquadLineup, Venue } from '../src/shared/types.js';

const players = [...modern, ...legends] as Player[];
const playerMap = new Map(players.map(p => [p.id, p]));

describe('reference auction flows', () => {
  it('offers the three configured pool sizes with unique profiles', () => {
    for (const [mode, size] of [['mega', 254], ['sprint5', 60], ['legends', 150]] as const) {
      const pool = buildAuctionPool(players, mode);
      expect(pool).toHaveLength(size);
      expect(new Set(pool.map(p => p.id)).size).toBe(size);
    }
    expect(buildAuctionPool(players, 'sprint5').filter(p => p.isOverseas).length).toBeLessThanOrEqual(20);
  });

  it('records unsold results for the activity feed', () => {
    const auction = createAuctionState({ mode: 'sprint5', timerSeconds: 10, seed: 9 }, {}, players);
    const player = playerMap.get(auction.currentPlayerId!)!;
    const resolved = resolveCurrentLot(auction, player, 100);
    expect(resolved.resolutions?.[0]).toMatchObject({ playerId: player.id, status: 'unsold', timestamp: 100 });
  });

  it('resolves repeated Super Overs deterministically with legal ball limits', () => {
    const auction = createAuctionState({ mode: 'sprint5', timerSeconds: 10, seed: 13 }, {}, players);
    const lineups = {} as Record<FranchiseCode, SquadLineup>;
    for (const f of FRANCHISES) {
      const roster = buildAuctionPool(players, 'sprint5').slice(FRANCHISES.indexOf(f) * 5, FRANCHISES.indexOf(f) * 5 + 5)
        .map(p => ({ playerId: p.id, purchasePriceLakhs: p.basePriceLakhs, acquiredVia: 'auction' as const, setCategory: p.auctionSet }));
      lineups[f.code] = autoBuildSquadLineup(f.code, roster, playerMap, 'sprint5');
    }
    const venue = venues[0] as Venue;
    const match = simulateFullMatch(createMatchState({ id: 'super-test', mode: 'sprint5', roundLabel: 'Test',
      homeTeam: 'MI', awayTeam: 'CSK', venue, lineups, playerMap, seed: auction.config.seed }), venue, playerMap);
    const result = simulateSuperOvers(match, playerMap);
    expect(result).toEqual(simulateSuperOvers(match, playerMap));
    expect(['MI', 'CSK']).toContain(result.winner);
    expect(result.rounds.length).toBeGreaterThan(0);
    for (const round of result.rounds) for (const innings of [round.first, round.second]) {
      expect(innings.balls).toBeLessThanOrEqual(6);
      expect(innings.wickets).toBeLessThanOrEqual(2);
    }
  });
});
