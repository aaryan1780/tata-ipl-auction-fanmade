import { DEFAULT_SETTINGS, FRANCHISES } from './constants.js';
import type {
  AuctionMode,
  FranchiseCode,
  SavedGameState,
  SquadLineup,
} from './types.js';

export const SAVE_STORAGE_KEY = 'cricpremier_ipl_save_v1';
export const CURRENT_SAVE_VERSION = 1;

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getDefaultStorage(): StorageLike | null {
  if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
    return globalThis.localStorage;
  }
  return null;
}

export function createEmptySquads(): Record<FranchiseCode, SquadLineup> {
  const squads = {} as Record<FranchiseCode, SquadLineup>;
  for (const f of FRANCHISES) {
    squads[f.code] = {
      franchise: f.code,
      playingXI: [],
      impactPool: [],
      captainId: null,
      viceCaptainId: null,
      wicketkeeperId: null,
      powerplayBowlers: [],
      deathBowlers: [],
      bowlingOrderPlan: [],
    };
  }
  return squads;
}

export function createInitialSaveState(
  managerName: string = 'Team Director',
  userFranchise: FranchiseCode = 'MI',
  auctionMode: AuctionMode = 'mega'
): SavedGameState {
  return {
    version: CURRENT_SAVE_VERSION,
    savedAt: new Date().toISOString(),
    managerName,
    userFranchise,
    auctionMode,
    auctionState: null,
    squads: createEmptySquads(),
    trades: [],
    tournament: null,
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function serializeSaveGame(save: SavedGameState): string {
  const payload: SavedGameState = {
    ...save,
    version: CURRENT_SAVE_VERSION,
    savedAt: new Date().toISOString(),
  };
  return JSON.stringify(payload);
}

export function deserializeSaveGame(raw: string): SavedGameState | null {
  try {
    const parsed = JSON.parse(raw) as Partial<SavedGameState>;
    if (!parsed || typeof parsed !== 'object') return null;
    if (!parsed.managerName || !parsed.userFranchise || !parsed.auctionMode) {
      return null;
    }
    return {
      version: parsed.version ?? CURRENT_SAVE_VERSION,
      savedAt: parsed.savedAt ?? new Date().toISOString(),
      managerName: parsed.managerName,
      userFranchise: parsed.userFranchise,
      auctionMode: parsed.auctionMode,
      auctionState: parsed.auctionState ?? null,
      squads: parsed.squads ?? createEmptySquads(),
      trades: Array.isArray(parsed.trades) ? parsed.trades : [],
      tournament: parsed.tournament ?? null,
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
    };
  } catch {
    return null;
  }
}

export function saveGameToStorage(
  save: SavedGameState,
  storage: StorageLike | null = getDefaultStorage()
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(SAVE_STORAGE_KEY, serializeSaveGame(save));
    return true;
  } catch {
    return false;
  }
}

export function loadGameFromStorage(
  storage: StorageLike | null = getDefaultStorage()
): SavedGameState | null {
  if (!storage) return null;
  const raw = storage.getItem(SAVE_STORAGE_KEY);
  if (!raw) return null;
  return deserializeSaveGame(raw);
}

export function clearSavedGame(
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  storage.removeItem(SAVE_STORAGE_KEY);
}
