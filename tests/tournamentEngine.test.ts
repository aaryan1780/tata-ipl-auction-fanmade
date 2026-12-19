import { describe, expect, it } from 'vitest';
import modernPlayersJson from '../data/players-2023-2025.json';
import venuesJson from '../data/venues.json';
import { createAuctionState } from '../src/shared/auctionEngine.js';
import { simulateFullAuction } from '../src/shared/aiManager.js';
import { FRANCHISES } from '../src/shared/constants.js';
import { SeededRNG } from '../src/shared/rng.js';
import { autoBuildSquadLineup } from '../src/shared/squadValidator.js';
import {
  calculateNRR,
  computeTournamentAwards,
  createTournamentState,
  simulateEntireTournament,
  simulateNextRound,
} from '../src/shared/tournamentEngine.js';
import type { FranchiseCode, Player, SquadLineup, Venue } from '../src/shared/types.js';

const players = modernPlayersJson as Player[];
const venues = venuesJson as Venue[];
const playerMap = new Map(players.map((p) => [p.id, p]));

describe('tournamentEngine', () => {
  it('generates 70 league matches (14 per team) + 4 IPL playoff fixtures', () => {
    const t = createTournamentState({ id: 't_mega', mode: 'mega', seed: 42 });
    const league = t.fixtures.filter((f) => f.stage === 'league');
    const playoffs = t.fixtures.filter((f) => f.stage !== 'league');

    expect(league).toHaveLength(70);
    expect(playoffs).toHaveLength(4);

    const matchCounts: Record<string, number> = {};
    for (const fx of league) {
      expect(fx.homeTeam).not.toBe(fx.awayTeam);
      matchCounts[fx.homeTeam!] = (matchCounts[fx.homeTeam!] ?? 0) + 1;
      matchCounts[fx.awayTeam!] = (matchCounts[fx.awayTeam!] ?? 0) + 1;
    }
    for (const f of FRANCHISES) {
      expect(matchCounts[f.code]).toBe(14);
    }
  });

  it('calculates Net Run Rate accurately', () => {
    // Team scored 180 in 20 overs (120 balls), conceded 160 in 20 overs (120 balls) -> +1.000
    expect(calculateNRR(180, 120, 160, 120)).toBe(1);
    // Team chased 151 in 15.0 overs (90 balls), conceded 150 in 20 overs (120 balls) -> 10.0 - 7.5 = +2.500
    expect(calculateNRR(150, 90, 150, 120)).toBe(2.5);
  });

  it('simulates full 74-match IPL tournament with playoffs, champion, and season awards', () => {
    const initAuction = createAuctionState({ mode: 'mega', timerSeconds: 10, seed: 909 }, {}, players);
    const doneAuction = simulateFullAuction(initAuction, players, playerMap, new SeededRNG(909));
    const lineups = {} as Record<FranchiseCode, SquadLineup>;
    for (const f of FRANCHISES) {
      lineups[f.code] = autoBuildSquadLineup(f.code, doneAuction.teams[f.code].roster, playerMap, 'mega');
    }

    let tournament = createTournamentState({ id: 't_full', mode: 'mega', seed: 909 });
    // Test simulating one round first
    tournament = simulateNextRound(tournament, lineups, venues, playerMap);
    expect(tournament.fixtures.filter((f) => f.status === 'completed')).toHaveLength(5);

    // Simulate rest of season
    tournament = simulateEntireTournament(tournament, lineups, venues, playerMap);

    expect(tournament.champion).not.toBeNull();
    expect(tournament.runnerUp).not.toBeNull();
    expect(tournament.champion).not.toBe(tournament.runnerUp);
    expect(tournament.fixtures.every((f) => f.status === 'completed')).toBe(true);

    // Verify every team played 14 league matches
    for (const row of tournament.pointsTable) {
      expect(row.played).toBe(14);
      expect(row.won + row.lost + row.tied).toBe(14);
    }

    // Verify playoffs matched top 4
    const top4 = new Set(tournament.pointsTable.slice(0, 4).map((r) => r.franchise));
    expect(top4.has(tournament.champion!)).toBe(true);

    const awards = computeTournamentAwards(tournament);
    expect(awards.orangeCap).not.toBeNull();
    expect(awards.purpleCap).not.toBeNull();
    expect(awards.mvp).not.toBeNull();
    expect(awards.orangeCap!.runs).toBeGreaterThan(200);
    expect(awards.purpleCap!.wickets).toBeGreaterThan(8);
  });
});
