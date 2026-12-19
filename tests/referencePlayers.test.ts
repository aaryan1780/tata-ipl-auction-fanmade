import { describe, expect, it } from 'vitest';
import rows from '../data/reference-player-list.json';
import modern from '../data/players-2023-2025.json';
import legends from '../data/legends.json';
import { buildReferencePool } from '../src/shared/referencePlayers.js';
import type { Player } from '../src/shared/types.js';

describe('public player list', () => {
  it('builds both complete pools with unique ids and source totals', () => {
    const a = buildReferencePool(rows[0], modern as Player[], 'modern');
    const b = buildReferencePool(rows[1], legends as Player[], 'legends');
    expect(a).toHaveLength(254);
    expect(b).toHaveLength(150);
    expect(new Set([...a, ...b].map(p => p.id)).size).toBe(404);
    expect([...a, ...b].every(p => p.referenceTotals && p.basePriceLakhs > 0)).toBe(true);
    expect(a.find(p => p.name === 'Virat Kohli')?.referenceTotals?.runs).toBe(9336);
  });
});
