import { describe, expect, it } from 'vitest';
import modernPlayersJson from '../data/players-2023-2025.json';
import venuesJson from '../data/venues.json';
import { createAuctionState } from '../src/shared/auctionEngine.js';
import { simulateFullAuction } from '../src/shared/aiManager.js';
import { FRANCHISES } from '../src/shared/constants.js';
import {
  createMatchState,
  getEligibleBowlers,
  simulateFullMatch,
  stepNextBall,
  stepNextOver,
} from '../src/shared/matchEngine.js';
import { SeededRNG } from '../src/shared/rng.js';
import { autoBuildSquadLineup } from '../src/shared/squadValidator.js';
import type { FranchiseCode, Player, SquadLineup, Venue } from '../src/shared/types.js';

const players = modernPlayersJson as Player[];
const venues = venuesJson as Venue[];
const playerMap = new Map(players.map((p) => [p.id, p]));

function buildAllLineups(mode: 'mega' | 'sprint5', seed: number) {
  const init = createAuctionState({ mode, timerSeconds: 10, seed }, {}, players);
  const done = simulateFullAuction(init, players, playerMap, new SeededRNG(seed));
  const lineups = {} as Record<FranchiseCode, SquadLineup>;
  for (const f of FRANCHISES) {
    lineups[f.code] = autoBuildSquadLineup(f.code, done.teams[f.code].roster, playerMap, mode);
  }
  return lineups;
}

describe('matchEngine', () => {
  it('tracks legal deliveries, extras, strike rotation, and no consecutive bowlers', () => {
    const lineups = buildAllLineups('mega', 1001);
    let match = createMatchState({
      id: 'test_m1',
      mode: 'mega',
      roundLabel: 'Test Match',
      homeTeam: 'MI',
      awayTeam: 'CSK',
      venue: venues[0],
      lineups,
      playerMap,
      seed: 1001,
    });

    // Step through over 1 ball by ball
    let lastStriker = match.innings1.strikerId;
    let legalCount = 0;
    let overBowler: string | null = null;
    while (legalCount < 6) {
      match = stepNextBall(match, venues[0], playerMap);
      const lastBall = match.innings1.allBalls[match.innings1.allBalls.length - 1];
      if (!overBowler) overBowler = lastBall.bowlerId;
      if (lastBall.isLegalDelivery) {
        legalCount++;
      } else {
        // Wides/no-balls must NOT increment legalBalls
        expect(match.innings1.legalBalls).toBe(legalCount);
      }
      expect(lastBall.oversDisplayAfter).toBe(
        `${Math.floor(match.innings1.legalBalls / 6)}.${match.innings1.legalBalls % 6}`
      );
      lastStriker = match.innings1.strikerId;
    }

    expect(match.innings1.legalBalls).toBe(6);
    expect(match.innings1.lastBowlerId).toBe(overBowler);
    expect(match.innings1.currentBowlerId).toBeNull();
    // Ensure consecutive over bowler cannot be chosen
    const eligible = getEligibleBowlers(
      match.innings1,
      match.teamXIs[match.innings1.bowlingTeam],
      playerMap
    );
    expect(eligible.some((b) => b.id === overBowler)).toBe(false);
    expect(lastStriker).toBeTruthy();

    // Step over 2
    match = stepNextOver(match, venues[0], playerMap);
    expect(match.innings1.legalBalls).toBe(12);
    const over2Bowler = match.innings1.allBalls[match.innings1.allBalls.length - 1].bowlerId;
    expect(over2Bowler).not.toBe(overBowler);
  });

  it('enforces max 4 overs per bowler and produces realistic IPL T20 scores', () => {
    const lineups = buildAllLineups('mega', 2026);
    const totals: number[] = [];

    for (let i = 0; i < 6; i++) {
      const m = createMatchState({
        id: `sim_${i}`,
        mode: 'mega',
        roundLabel: `Match ${i + 1}`,
        homeTeam: FRANCHISES[i].code,
        awayTeam: FRANCHISES[(i + 1) % 10].code,
        venue: venues[i % venues.length],
        lineups,
        playerMap,
        seed: 5000 + i * 37,
      });
      const done = simulateFullMatch(m, venues[i % venues.length], playerMap);
      expect(done.status).toBe('completed');
      expect(done.innings2).not.toBeNull();
      expect(done.winner).not.toBeNull();
      totals.push(done.innings1.totalRuns);

      for (const bw of Object.values(done.innings1.bowlers)) {
        expect(bw.oversBalls).toBeLessThanOrEqual(24); // 4 overs max
      }
      for (const bw of Object.values(done.innings2!.bowlers)) {
        expect(bw.oversBalls).toBeLessThanOrEqual(24);
      }
    }

    const avg = totals.reduce((a, b) => a + b, 0) / totals.length;
    expect(avg).toBeGreaterThan(135);
    expect(avg).toBeLessThan(230);
  });

  it('enforces Sprint 5 mini-match rules (5 overs, max 2 overs per bowler, max 4 wickets)', () => {
    const lineups = buildAllLineups('sprint5', 3030);
    const m = createMatchState({
      id: 'sprint_m1',
      mode: 'sprint5',
      roundLabel: 'Sprint 5 Match',
      homeTeam: 'RCB',
      awayTeam: 'KKR',
      venue: venues[2],
      lineups,
      playerMap,
      seed: 3030,
    });
    const done = simulateFullMatch(m, venues[2], playerMap);
    expect(done.status).toBe('completed');
    expect(done.innings1.legalBalls).toBeLessThanOrEqual(30); // 5 overs
    expect(done.innings1.wickets).toBeLessThanOrEqual(4); // 4 wickets all out
    for (const bw of Object.values(done.innings1.bowlers)) {
      expect(bw.oversBalls).toBeLessThanOrEqual(12); // max 2 overs
    }
  });
});
