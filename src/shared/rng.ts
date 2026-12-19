/**
 * Deterministic seeded PRNG (Mulberry32) so auctions, matches, and tournaments
 * can be reproduced cleanly during automated testing and debugging.
 */
export class SeededRNG {
  private state: number;

  constructor(seed: number = Date.now()) {
    this.state = (seed >>> 0) || 1;
  }

  getState(): number {
    return this.state >>> 0;
  }

  setState(state: number): void {
    this.state = (state >>> 0) || 1;
  }

  /** Returns float in [0, 1) */
  next(): number {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Returns integer in [min, max] inclusive */
  int(min: number, max: number): number {
    return Math.floor(this.next() * (max - min + 1)) + min;
  }

  /** Picks one item from non-empty array */
  pick<T>(items: readonly T[]): T {
    if (items.length === 0) {
      throw new Error('Cannot pick from empty array');
    }
    return items[Math.floor(this.next() * items.length)];
  }

  /** Weighted random pick */
  weightedPick<T>(items: ReadonlyArray<{ item: T; weight: number }>): T {
    let total = 0;
    for (const entry of items) {
      if (entry.weight > 0) total += entry.weight;
    }
    if (total <= 0) {
      return items[0].item;
    }
    let roll = this.next() * total;
    for (const entry of items) {
      if (entry.weight <= 0) continue;
      roll -= entry.weight;
      if (roll <= 0) return entry.item;
    }
    return items[items.length - 1].item;
  }

  /** Fisher-Yates shuffle returning a new array */
  shuffle<T>(items: readonly T[]): T[] {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }
}
