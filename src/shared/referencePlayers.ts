import { buildDerivedRatings } from './playerRatings.js';
import type { AuctionSetCategory, HistoricalStats, Player, PlayingRole } from './types.js';

const countries: Record<string, string> = {
  IND: 'India', AUS: 'Australia', ENG: 'England', RSA: 'South Africa', NZ: 'New Zealand',
  WI: 'West Indies', SL: 'Sri Lanka', AFG: 'Afghanistan', BAN: 'Bangladesh', PAK: 'Pakistan', ZIM: 'Zimbabwe',
};
const normalize = (name: string) => name.toLowerCase().replace(/[^a-z]/g, '');
const aliases: Record<string, string> = { kuldeepsinghyadav: 'kuldepyadav' };

function numberOrNull(value: string): number | null {
  const clean = value.replace(/,/g, '');
  return /^\d+$/.test(clean) ? Number(clean) : null;
}

function price(value: string): number {
  const amount = Number(value.match(/[\d.]+/)?.[0] ?? 0);
  return Math.round(amount * (value.includes('Cr') ? 100 : 1));
}

function setCategory(set: string, pool: Player['pool'], role: string): AuctionSetCategory {
  if (set.includes('Marquee')) return 'Marquee';
  if (pool === 'legends') return 'All-Time Legends';
  if (set.startsWith('U')) return 'Uncapped';
  if (set.startsWith('AL')) return 'Capped All-Rounders';
  if (set.startsWith('WK')) return 'Capped Wicketkeepers';
  if (set.startsWith('FA')) return 'Capped Fast Bowlers';
  if (role === 'Bowler') return 'Capped Fast Bowlers';
  if (role === 'All-rounder') return 'Capped All-Rounders';
  if (role === 'Wicket-keeper') return 'Capped Wicketkeepers';
  return 'Capped Batters';
}

function emptyStats(): HistoricalStats {
  return {
    matches: null, innings: null, runs: null, battingAvg: null, strikeRate: null, highestScore: null,
    fifties: null, hundreds: null, wickets: null, bowlingAvg: null, economy: null,
    bowlingStrikeRate: null, bestBowling: null, recentSeasons: [],
    phaseStats: { powerplay: null, middle: null, death: null },
    matchupStats: { vsPace: null, vsSpin: null, vsLeftHand: null, vsRightHand: null },
    dataProvenance: { source: 'MegaAuction public player list', license: 'Public factual totals', status: 'custom-imported',
      lastUpdated: '2026-12-19', notes: 'Only the public table totals are available. Detailed splits are unavailable.' },
  };
}

/** Combine public list fields with the existing, separately sourced detailed profiles. */
export function buildReferencePool(rows: string[][], existing: readonly Player[], pool: Player['pool']): Player[] {
  const byName = new Map(existing.map(p => [normalize(p.name), p]));
  return rows.slice(1).map(([name, role, origin, base, set, matches, runs, wickets]) => {
    const key = normalize(name);
    const previous = byName.get(aliases[key] ?? key);
    const code = origin.replace(' ✈', '').trim();
    const country = countries[code] ?? code;
    const category = setCategory(set, pool, role);
    const playingRole: PlayingRole = role === 'Wicket-keeper' ? 'Wicketkeeper' : role === 'Bowler' ? 'Fast bowler'
      : role === 'All-rounder' ? 'Batting all-rounder' : 'Middle-order batter';
    const bowlingCategory = role === 'Bowler' || role === 'All-rounder' ? 'pace' : 'none';
    const historicalStats = previous?.historicalStats ?? emptyStats();
    const matchCount = numberOrNull(matches) ?? 0;
    const runRate = matchCount ? (numberOrNull(runs) ?? 0) / matchCount : 0;
    const wicketRate = matchCount ? (numberOrNull(wickets) ?? 0) / matchCount : 0;
    const baseRatings = previous?.derivedRatings ?? buildDerivedRatings({ role: playingRole, battingHand: 'Unknown',
      bowlingCategory, battingHint: role === 'Bowler' ? 42 : Math.round(Math.min(88, 62 + runRate * 0.9)),
      bowlingHint: role === 'Bowler' || role === 'All-rounder' ? Math.round(Math.min(88, 57 + wicketRate * 20)) : 35,
      fieldingHint: 70, recentForm: 'Steady' });
    const derivedRatings = key === 'noorahmad'
      ? { ...baseRatings, overall: 92, ratingSource: 'Overall set to 92 by user preference' }
      : baseRatings;
    const fallback: Player = {
      id: `${pool === 'modern' ? 'ipl' : 'leg'}_ref_${key}`, name, initials: name.split(/\s+/).filter(Boolean).map(s => s[0]).filter((_, i, a) => i === 0 || i === a.length - 1).join('').toUpperCase(),
      country, nationality: country, isOverseas: code !== 'IND', isCapped: !set.startsWith('U'),
      isWicketkeeper: role === 'Wicket-keeper', role: playingRole, battingHand: 'Unknown', bowlingStyle: 'Unknown',
      bowlingCategory, age: null, historicalStats, derivedRatings, basePriceLakhs: price(base), pool, auctionSet: category,
    };
    return {
      ...fallback, ...previous, name, country, nationality: country, isOverseas: code !== 'IND', isWicketkeeper: role === 'Wicket-keeper',
      basePriceLakhs: price(base), pool, auctionSet: category,
      referenceRole: role as Player['referenceRole'], referenceSet: set,
      referenceTotals: { matches: numberOrNull(matches), runs: numberOrNull(runs), wickets: numberOrNull(wickets), source: 'https://megaauction.in/player-list' },
    } satisfies Player;
  });
}
