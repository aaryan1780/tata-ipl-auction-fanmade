import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { importCricsheetMatchesIntoPlayers, type CricsheetMatchJSON } from '../src/shared/playerDb.js';
import type { Player } from '../src/shared/types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function main() {
  const inputPath = process.argv[2];
  const targetDb = process.argv[3] === 'legends' ? 'legends.json' : 'players-2023-2025.json';

  if (!inputPath) {
    console.error('Usage: tsx scripts/import-cricsheet.ts <path-to-cricsheet-json-or-dir> [modern|legends]');
    process.exit(1);
  }

  const resolvedInput = path.resolve(process.cwd(), inputPath);
  if (!fs.existsSync(resolvedInput)) {
    console.error(`Input path not found: ${resolvedInput}`);
    process.exit(1);
  }

  const matchFiles: string[] = [];
  if (fs.statSync(resolvedInput).isDirectory()) {
    for (const file of fs.readdirSync(resolvedInput)) {
      if (file.endsWith('.json')) {
        matchFiles.push(path.join(resolvedInput, file));
      }
    }
  } else {
    matchFiles.push(resolvedInput);
  }

  const matches: CricsheetMatchJSON[] = [];
  for (const file of matchFiles) {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf-8'));
    if (Array.isArray(parsed)) {
      matches.push(...parsed);
    } else {
      matches.push(parsed);
    }
  }

  const dbPath = path.join(rootDir, 'data', targetDb);
  const existingPlayers: Player[] = JSON.parse(fs.readFileSync(dbPath, 'utf-8'));
  const result = importCricsheetMatchesIntoPlayers(existingPlayers, matches);

  fs.writeFileSync(dbPath, JSON.stringify(result.updatedPlayers, null, 2), 'utf-8');
  console.log(
    `Processed ${result.processedMatches} Cricsheet match(es). Updated ${result.matchedCount} player(s) in data/${targetDb}.`
  );
}

main();
