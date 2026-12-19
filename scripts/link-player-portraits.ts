import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { buildReferencePool } from '../src/shared/referencePlayers.js';
import type { Player } from '../src/shared/types.js';

interface Credit { src: string; source: string; author: string; license: string; licenseUrl: string; changes: string }
const read = <T>(file: string): T => JSON.parse(readFileSync(resolve(file), 'utf8')) as T;
const modern = read<Player[]>('data/players-2023-2025.json');
const legends = read<Player[]>('data/legends.json');
const rows = read<string[][][]>('data/reference-player-list.json');
const creditsPath = 'public/player-portraits/credits.json';
const credits = read<Record<string, Credit>>(creditsPath);
const normalize = (name: string) => {
  const key = name.toLowerCase().replace(/[^a-z]/g, '');
  return key === 'kuldeepsinghyadav' ? 'kuldepyadav' : key;
};
const byName = new Map<string, Credit>();
for (const player of [...modern, ...legends]) {
  if (credits[player.id] && !byName.has(normalize(player.name))) {
    byName.set(normalize(player.name), credits[player.id]);
  }
}
const pool = [...buildReferencePool(rows[0], modern, 'modern'), ...buildReferencePool(rows[1], legends, 'legends')];
let linked = 0;
for (const player of pool) {
  const credit = byName.get(normalize(player.name));
  if (!credits[player.id] && credit) {
    credits[player.id] = credit;
    linked++;
  }
}
writeFileSync(resolve(creditsPath), JSON.stringify(credits, null, 2) + '\n');
console.log(`Linked ${linked} additional portraits. ${pool.filter(p => credits[p.id]).length}/${pool.length} pool entries have portraits.`);
