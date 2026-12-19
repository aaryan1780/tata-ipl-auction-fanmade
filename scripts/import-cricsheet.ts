import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { importCricsheetMatchesIntoPlayers, type CricsheetMatchJSON } from '../src/shared/playerDb.js';
import type { Player } from '../src/shared/types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function loadMatches(resolvedInput: string): CricsheetMatchJSON[] {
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
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf-8'));
      if (Array.isArray(parsed)) matches.push(...parsed);
      else matches.push(parsed);
    } catch {
      console.warn(`Skipped unreadable JSON file: ${file}`);
    }
  }
  return matches;
}

function main() {
  const inputPath = process.argv[2];
  const targetArg = process.argv[3] ?? 'both';

  if (!inputPath) {
    console.error('Usage: tsx scripts/import-cricsheet.ts <path-to-cricsheet-json-or-dir> [modern|legends|both]');
    process.exit(1);
  }

  const resolvedInput = path.resolve(process.cwd(), inputPath);
  if (!fs.existsSync(resolvedInput)) {
    console.error(`Input path not found: ${resolvedInput}`);
    process.exit(1);
  }

  console.log(`Loading Cricsheet JSON match files from ${resolvedInput}...`);
  const matches = loadMatches(resolvedInput);
  console.log(`Loaded ${matches.length} match file(s).`);

  const modernPath = path.join(rootDir, 'data', 'players-2023-2025.json');
  const legendsPath = path.join(rootDir, 'data', 'legends.json');

  const targets: Array<{ label: string; file: string }> =
    targetArg === 'modern'
      ? [{ label: 'modern', file: modernPath }]
      : targetArg === 'legends'
      ? [{ label: 'legends', file: legendsPath }]
      : [
          { label: 'modern', file: modernPath },
          { label: 'legends', file: legendsPath },
        ];

  const allLoaded: Player[] = [];
  const metaMap = new Map<string, { label: string; file: string }>();
  for (const t of targets) {
    const arr: Player[] = JSON.parse(fs.readFileSync(t.file, 'utf-8'));
    for (const p of arr) {
      allLoaded.push(p);
      metaMap.set(p.id, t);
    }
  }

  // Import together so batter/bowler hand & style lookups work across both pools
  const summary = importCricsheetMatchesIntoPlayers(allLoaded, matches);

  const grouped = new Map<string, Player[]>();
  for (const p of summary.updatedPlayers) {
    const meta = metaMap.get(p.id)!;
    const arr = grouped.get(meta.file) ?? [];
    arr.push(p);
    grouped.set(meta.file, arr);
  }

  for (const t of targets) {
    const updatedArr = grouped.get(t.file) ?? [];
    fs.writeFileSync(t.file, JSON.stringify(updatedArr, null, 2), 'utf-8');
    console.log(`Wrote ${updatedArr.length} profiles to ${path.relative(rootDir, t.file)}`);
  }

  console.log('\n=== CRICSHEET IMPORT VERIFICATION REPORT ===');
  console.log(`Processed Matches : ${summary.processedMatches}`);
  console.log(`Seasons Covered   : ${summary.seasonsCovered[0]}–${summary.seasonsCovered[summary.seasonsCovered.length - 1]} (${summary.seasonsCovered.length} seasons)`);
  console.log(`Total Updated     : ${summary.matchedCount} / ${allLoaded.length}`);
  console.log(`  Modern Updated  : ${summary.modernUpdated}`);
  console.log(`  Legends Updated : ${summary.legendsUpdated}`);
  console.log(`Still Missing     : ${summary.missingPlayers.length}`);

  const checkNames = ['Virat Kohli', 'Rashid Khan', 'Jasprit Bumrah', 'MS Dhoni', 'Rohit Sharma', 'Sunil Narine'];
  console.log('\nSample Verified Profiles:');
  for (const name of checkNames) {
    const p = summary.updatedPlayers.find((x) => x.name === name);
    if (!p) continue;
    const hs = p.historicalStats;
    console.log(
      `  ${p.name} (${p.cricsheetId ?? 'no-id'}): ${hs.matches}M | ${hs.runs}R (Avg ${hs.battingAvg}, SR ${hs.strikeRate}, HS ${hs.highestScore}) | ${hs.wickets}W (Econ ${hs.economy}, Best ${hs.bestBowling}) | ${hs.catches}ct ${hs.stumpings}st | Seasons ${hs.recentSeasons[0]?.season}-${hs.recentSeasons[hs.recentSeasons.length - 1]?.season}`
    );
  }
}

main();
