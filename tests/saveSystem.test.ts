import { describe, expect, it } from 'vitest';
import sampleMatchJson from '../data/sample-cricsheet-match.json';
import modernPlayersJson from '../data/players-2023-2025.json';
import { createAuctionState } from '../src/shared/auctionEngine.js';
import { importCricsheetMatchesIntoPlayers, type CricsheetMatchJSON } from '../src/shared/playerDb.js';
import {
  clearSavedGame,
  createInitialSaveState,
  loadGameFromStorage,
  saveGameToStorage,
  type StorageLike,
} from '../src/shared/saveSystem.js';
import type { Player } from '../src/shared/types.js';

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => {
      store.set(k, v);
    },
    removeItem: (k) => {
      store.delete(k);
    },
  };
}

describe('saveSystem and cricsheet importer', () => {
  it('saves, restores, and clears game state cleanly', () => {
    const storage = createMemoryStorage();
    const players = modernPlayersJson as Player[];
    const auctionState = createAuctionState({ mode: 'mega', timerSeconds: 15, seed: 55 }, {}, players);

    const save = createInitialSaveState('Coach Arjun', 'CSK', 'mega');
    save.auctionState = auctionState;

    expect(saveGameToStorage(save, storage)).toBe(true);
    const loaded = loadGameFromStorage(storage);
    expect(loaded).not.toBeNull();
    expect(loaded!.managerName).toBe('Coach Arjun');
    expect(loaded!.userFranchise).toBe('CSK');
    expect(loaded!.auctionState?.currentPlayerId).toBe(auctionState.currentPlayerId);

    clearSavedGame(storage);
    expect(loadGameFromStorage(storage)).toBeNull();
  });

  it('imports verified ball-by-ball statistics from Cricsheet match JSON without fabricating missing players', () => {
    const players = modernPlayersJson as Player[];
    const result = importCricsheetMatchesIntoPlayers(players, [
      sampleMatchJson as CricsheetMatchJSON,
    ]);

    expect(result.processedMatches).toBe(1);
    expect(result.matchedCount).toBeGreaterThanOrEqual(6);

    const kohli = result.updatedPlayers.find((p) => p.name === 'Virat Kohli')!;
    expect(kohli.historicalStats.runs).toBe(9); // 4 + 1 + 4 from sample match
    expect(kohli.historicalStats.dataProvenance.status).toBe('cricsheet-imported');
    expect(kohli.derivedRatings.isEstimated).toBe(false);

    // Unmatched players retain their existing verified or estimated data.
    const bumrah = result.updatedPlayers.find((p) => p.name === 'Jasprit Bumrah')!;
    const original = players.find((p) => p.name === 'Jasprit Bumrah')!;
    expect(bumrah.historicalStats).toEqual(original.historicalStats);
    expect(bumrah.derivedRatings).toEqual(original.derivedRatings);
  });
});
