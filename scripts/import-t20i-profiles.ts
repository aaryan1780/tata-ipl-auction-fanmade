import fs from 'node:fs';
import path from 'node:path';
import { importCricsheetMatchesIntoPlayers, type CricsheetMatchJSON } from '../src/shared/playerDb.js';
import type { Player } from '../src/shared/types.js';

const dir = process.argv[2];
const domestic = process.argv[3] === 'sma';
if (!dir) throw new Error('Provide a directory of Cricsheet T20I JSON files.');
const matches: CricsheetMatchJSON[] = fs.readdirSync(dir).filter(f => f.endsWith('.json'))
  .map(f => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
const files = ['data/players-2023-2025.json', 'data/legends.json'];
const pools = files.map(f => JSON.parse(fs.readFileSync(f, 'utf8')) as Player[]);
const players = pools.flat();
const result = importCricsheetMatchesIntoPlayers(players, matches);
const updated = new Map(result.updatedPlayers.map(p => [p.id, p]));
let count = 0;
for (let i = 0; i < files.length; i++) {
  const next = pools[i].map(p => {
    const candidate = updated.get(p.id)!;
    if (!candidate.cricsheetId || candidate === p || p.historicalStats.dataProvenance.status === 'cricsheet-imported' || (domestic && p.internationalT20Stats)) return p;
    count++;
    const stats = candidate.historicalStats;
    const competition = domestic ? 'Syed Mushtaq Ali Trophy' : 'T20I';
    const profile = { ...stats, dataProvenance: {
      ...stats.dataProvenance, source: `Cricsheet ${competition} Ball-by-Ball Dataset`,
      notes: `Computed from ${stats.matches} Cricsheet ${competition} match(es).`,
    } };
    return { ...p, cricsheetId: candidate.cricsheetId, derivedRatings: {
      ...candidate.derivedRatings, ratingSource: `Gameplay ratings derived from Cricsheet ${competition} records`,
    }, ...(domestic ? { domesticT20Stats: profile } : { internationalT20Stats: profile }) };
  });
  fs.writeFileSync(files[i], JSON.stringify(next, null, 2));
}
console.log(`Added T20I performance profiles for ${count} players from ${matches.length} matches.`);
