import { describe, expect, it } from 'vitest';
import modernPlayersJson from '../data/players-2023-2025.json';
import { createAuctionState } from '../src/shared/auctionEngine.js';
import { simulateFullAuction } from '../src/shared/aiManager.js';
import { SeededRNG } from '../src/shared/rng.js';
import {
  autoBuildSquadLineup,
  canSubstituteImpactPlayer,
  evaluateAndApplyTrade,
  validateSquadLineup,
} from '../src/shared/squadValidator.js';
import type { Player } from '../src/shared/types.js';

const players = modernPlayersJson as Player[];
const playerMap = new Map(players.map((p) => [p.id, p]));

describe('squadValidator', () => {
  it('auto-builds and validates a legal Playing XI with WK, <=4 overseas, and >=5 bowlers', () => {
    const init = createAuctionState({ mode: 'mega', timerSeconds: 10, seed: 512 }, {}, players);
    const done = simulateFullAuction(init, players, playerMap, new SeededRNG(512));

    const lineup = autoBuildSquadLineup('MI', done.teams.MI.roster, playerMap, 'mega');
    const result = validateSquadLineup(lineup, done.teams.MI.roster, playerMap, 'mega');

    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.overseasCount).toBeLessThanOrEqual(4);
    expect(result.wicketkeeperCount).toBeGreaterThanOrEqual(1);
    expect(result.bowlingOptionsCount).toBeGreaterThanOrEqual(5);
  });

  it('rejects Playing XI with >4 overseas players or missing wicketkeeper', () => {
    const overseas = players
      .filter((p) => p.isOverseas && !p.isWicketkeeper && p.pool === 'modern')
      .slice(0, 5);
    const domestic = players
      .filter((p) => !p.isOverseas && !p.isWicketkeeper && p.pool === 'modern')
      .slice(0, 6);
    const roster = [...overseas, ...domestic].map((p) => ({
      playerId: p.id,
      purchasePriceLakhs: 100,
      acquiredVia: 'auction' as const,
      setCategory: p.auctionSet,
    }));

    const result = validateSquadLineup(
      {
        franchise: 'RCB',
        playingXI: roster.map((r) => r.playerId),
        impactPool: [],
        captainId: roster[0].playerId,
        viceCaptainId: roster[1].playerId,
        wicketkeeperId: null,
        powerplayBowlers: [],
        deathBowlers: [],
        bowlingOrderPlan: [],
      },
      roster,
      playerMap,
      'mega'
    );

    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.includes('overseas'))).toBe(true);
    expect(result.errors.some((e) => e.includes('wicketkeeper'))).toBe(true);
  });

  it('enforces IPL Impact Player overseas eligibility rule', () => {
    const overseas4 = players.filter((p) => p.isOverseas && p.pool === 'modern').slice(0, 5);
    const domestic7 = players.filter((p) => !p.isOverseas && p.pool === 'modern').slice(0, 8);
    const startingXI = [...overseas4.slice(0, 4), ...domestic7.slice(0, 7)].map((p) => p.id);
    const osSub = overseas4[4].id;
    const domSub = domestic7[7].id;

    // Starting XI already has 4 OS -> overseas Impact Player MUST be blocked
    const osRes = canSubstituteImpactPlayer(
      startingXI,
      [osSub, domSub],
      osSub,
      startingXI[0],
      false,
      playerMap,
      'mega'
    );
    expect(osRes.allowed).toBe(false);

    // Domestic Impact Player is allowed
    const domRes = canSubstituteImpactPlayer(
      startingXI,
      [osSub, domSub],
      domSub,
      startingXI[10],
      false,
      playerMap,
      'mega'
    );
    expect(domRes.allowed).toBe(true);
  });

  it('validates and executes fair player trades', () => {
    const init = createAuctionState({ mode: 'mega', timerSeconds: 10, seed: 888 }, {}, players);
    const done = simulateFullAuction(init, players, playerMap, new SeededRNG(888));

    // Make MI human and pick a high-rated MI player for a lower-rated CSK player
    done.teams.MI.isAI = false;
    const miBest = [...done.teams.MI.roster]
      .sort(
        (a, b) =>
          (playerMap.get(b.playerId)?.derivedRatings.overall ?? 0) -
          (playerMap.get(a.playerId)?.derivedRatings.overall ?? 0)
      )[0];
    const cskTarget = [...done.teams.CSK.roster]
      .sort(
        (a, b) =>
          (playerMap.get(a.playerId)?.derivedRatings.overall ?? 99) -
          (playerMap.get(b.playerId)?.derivedRatings.overall ?? 99)
      )
      .find(
        (r) =>
          !playerMap.get(r.playerId)?.isWicketkeeper &&
          Boolean(playerMap.get(r.playerId)?.isOverseas) ===
            Boolean(playerMap.get(miBest.playerId)?.isOverseas)
      );

    if (cskTarget) {
      const res = evaluateAndApplyTrade(
        {
          id: 't1',
          fromFranchise: 'MI',
          toFranchise: 'CSK',
          offeredPlayerId: miBest.playerId,
          requestedPlayerId: cskTarget.playerId,
          cashAdjustmentLakhs: 0,
          status: 'pending',
        },
        done.teams,
        playerMap,
        'mega'
      );
      expect(res.accepted).toBe(true);
      expect(res.updatedTeams!.MI.roster.some((r) => r.playerId === cskTarget.playerId)).toBe(true);
    }
  });
});
