import type {
  AuctionMode,
  AuctionSetCategory,
  Player,
  PlayingRole,
  Venue,
} from './types.js';
import { AUCTION_SET_ORDER } from './constants.js';
import { buildDerivedRatings } from './playerRatings.js';

export interface PlayerFilterOptions {
  search?: string;
  pool?: 'all' | 'modern' | 'legends';
  role?: PlayingRole | 'all';
  country?: string | 'all';
  overseas?: 'all' | 'domestic' | 'overseas';
  setCategory?: AuctionSetCategory | 'all';
  season?: number | 'all';
  minPriceLakhs?: number;
  maxPriceLakhs?: number;
}

export type PlayerSortField =
  | 'overall'
  | 'batting'
  | 'bowling'
  | 'basePriceLakhs'
  | 'runs'
  | 'wickets'
  | 'name';

export interface PlayerSortOptions {
  field: PlayerSortField;
  direction: 'asc' | 'desc';
}

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function filterPlayers(
  players: readonly Player[],
  filters: PlayerFilterOptions
): Player[] {
  const query = (filters.search ?? '').trim().toLowerCase();

  return players.filter((p) => {
    if (filters.pool && filters.pool !== 'all' && p.pool !== filters.pool) {
      return false;
    }
    if (filters.role && filters.role !== 'all' && p.role !== filters.role) {
      return false;
    }
    if (filters.country && filters.country !== 'all' && p.country !== filters.country) {
      return false;
    }
    if (filters.overseas === 'domestic' && p.isOverseas) {
      return false;
    }
    if (filters.overseas === 'overseas' && !p.isOverseas) {
      return false;
    }
    if (
      filters.setCategory &&
      filters.setCategory !== 'all' &&
      p.auctionSet !== filters.setCategory
    ) {
      return false;
    }
    if (
      filters.minPriceLakhs !== undefined &&
      p.basePriceLakhs < filters.minPriceLakhs
    ) {
      return false;
    }
    if (
      filters.maxPriceLakhs !== undefined &&
      p.basePriceLakhs > filters.maxPriceLakhs
    ) {
      return false;
    }
    if (filters.season && filters.season !== 'all') {
      const hasSeason = p.historicalStats.recentSeasons.some(
        (s) => s.season === filters.season
      );
      const hasIplTag = p.pool === 'modern';
      if (!hasSeason && !hasIplTag) return false;
      if (p.historicalStats.recentSeasons.length > 0 && !hasSeason) {
        return false;
      }
    }
    if (query) {
      const haystack = `${p.name} ${p.country} ${p.role} ${p.bowlingStyle} ${
        p.ipl2023To2025Teams?.join(' ') ?? ''
      }`.toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    return true;
  });
}

export function sortPlayers(
  players: readonly Player[],
  sort: PlayerSortOptions
): Player[] {
  const factor = sort.direction === 'asc' ? 1 : -1;
  const copy = [...players];
  const collator = new Intl.Collator(undefined, { sensitivity: 'base' });

  copy.sort((a, b) => {
    switch (sort.field) {
      case 'name':
        return factor * collator.compare(a.name, b.name);
      case 'basePriceLakhs':
        return factor * (a.basePriceLakhs - b.basePriceLakhs);
      case 'overall':
        return factor * (a.derivedRatings.overall - b.derivedRatings.overall);
      case 'batting':
        return factor * (a.derivedRatings.batting - b.derivedRatings.batting);
      case 'bowling':
        return factor * (a.derivedRatings.bowling - b.derivedRatings.bowling);
      case 'runs': {
        const ra = a.historicalStats.runs ?? -1;
        const rb = b.historicalStats.runs ?? -1;
        if (ra === -1 && rb === -1) {
          return factor * (a.derivedRatings.batting - b.derivedRatings.batting);
        }
        if (ra === -1) return 1;
        if (rb === -1) return -1;
        return factor * (ra - rb);
      }
      case 'wickets': {
        const wa = a.historicalStats.wickets ?? -1;
        const wb = b.historicalStats.wickets ?? -1;
        if (wa === -1 && wb === -1) {
          return factor * (a.derivedRatings.bowling - b.derivedRatings.bowling);
        }
        if (wa === -1) return 1;
        if (wb === -1) return -1;
        return factor * (wa - wb);
      }
    }
  });
  return copy;
}

/**
 * Selects the eligible pool and orders players by auction sets
 * (Marquee -> Capped sets -> Uncapped, or All-Time Legends).
 */
export function buildAuctionPool(
  allPlayers: readonly Player[],
  mode: AuctionMode
): Player[] {
  const eligible = allPlayers.filter((p) => {
    if (mode === 'legends') return p.pool === 'legends';
    if (mode === 'sprint5') {
      // Sprint 5 features top capped & marquee modern players for a brisk 5-player draft
      return p.pool === 'modern' && (p.isCapped || p.derivedRatings.overall >= 76);
    }
    return p.pool === 'modern';
  });

  const setRank = new Map<AuctionSetCategory, number>(
    AUCTION_SET_ORDER.map((cat, idx) => [cat, idx])
  );

  return [...eligible].sort((a, b) => {
    const rankDiff = (setRank.get(a.auctionSet) ?? 99) - (setRank.get(b.auctionSet) ?? 99);
    if (rankDiff !== 0) return rankDiff;
    return b.derivedRatings.overall - a.derivedRatings.overall;
  });
}

export interface CricsheetMatchJSON {
  info?: {
    season?: string | number;
    dates?: string[];
    teams?: string[];
    players?: Record<string, string[]>;
  };
  innings?: Array<{
    team: string;
    overs?: Array<{
      over: number;
      deliveries?: Array<{
        batter: string;
        bowler: string;
        non_striker?: string;
        runs?: { batter?: number; extras?: number; total?: number };
        extras?: { wides?: number; noballs?: number; byes?: number; legbyes?: number };
        wickets?: Array<{ kind?: string; player_out?: string }>;
      }>;
    }>;
  }>;
}

interface PlayerAccumulator {
  matches: Set<string>;
  batInnings: Set<string>;
  runs: number;
  ballsFaced: number;
  dismissals: number;
  inningsScores: Map<string, number>;
  ppBalls: number;
  ppRuns: number;
  midBalls: number;
  midRuns: number;
  deathBalls: number;
  deathRuns: number;
  vsLeftBalls: number;
  vsLeftRuns: number;
  vsLeftWkts: number;
  vsRightBalls: number;
  vsRightRuns: number;
  vsRightWkts: number;
  bowlBalls: number;
  bowlRuns: number;
  wickets: number;
  ppBowlBalls: number;
  ppBowlRuns: number;
  ppBowlWkts: number;
  midBowlBalls: number;
  midBowlRuns: number;
  midBowlWkts: number;
  deathBowlBalls: number;
  deathBowlRuns: number;
  deathBowlWkts: number;
  bestWkts: number;
  bestRuns: number;
  seasons: Map<number, { matches: Set<string>; runs: number; balls: number; wickets: number; bowlBalls: number; bowlRuns: number }>;
}

function getOrCreateAcc(map: Map<string, PlayerAccumulator>, name: string): PlayerAccumulator {
  const key = name.trim().toLowerCase();
  let acc = map.get(key);
  if (!acc) {
    acc = {
      matches: new Set(),
      batInnings: new Set(),
      runs: 0,
      ballsFaced: 0,
      dismissals: 0,
      inningsScores: new Map(),
      ppBalls: 0,
      ppRuns: 0,
      midBalls: 0,
      midRuns: 0,
      deathBalls: 0,
      deathRuns: 0,
      vsLeftBalls: 0,
      vsLeftRuns: 0,
      vsLeftWkts: 0,
      vsRightBalls: 0,
      vsRightRuns: 0,
      vsRightWkts: 0,
      bowlBalls: 0,
      bowlRuns: 0,
      wickets: 0,
      ppBowlBalls: 0,
      ppBowlRuns: 0,
      ppBowlWkts: 0,
      midBowlBalls: 0,
      midBowlRuns: 0,
      midBowlWkts: 0,
      deathBowlBalls: 0,
      deathBowlRuns: 0,
      deathBowlWkts: 0,
      bestWkts: 0,
      bestRuns: 999,
      seasons: new Map(),
    };
    map.set(key, acc);
  }
  return acc;
}

/**
 * Parses one or more Cricsheet JSON match objects and updates matching players'
 * historicalStats and derivedRatings without modifying players not present in the dataset.
 */
export function importCricsheetMatchesIntoPlayers(
  existingPlayers: readonly Player[],
  matches: readonly CricsheetMatchJSON[]
): { updatedPlayers: Player[]; matchedCount: number; processedMatches: number } {
  const accMap = new Map<string, PlayerAccumulator>();
  const playerByLowerName = new Map<string, Player>();
  for (const p of existingPlayers) {
    playerByLowerName.set(p.name.trim().toLowerCase(), p);
  }

  let processedMatches = 0;

  matches.forEach((match, matchIdx) => {
    if (!match || !Array.isArray(match.innings)) return;
    processedMatches++;
    const matchId = `${match.info?.dates?.[0] ?? 'm'}_${matchIdx}`;
    const rawSeason = match.info?.season;
    const seasonYear =
      typeof rawSeason === 'number'
        ? rawSeason
        : parseInt(String(rawSeason ?? '2024').slice(0, 4), 10) || 2024;

    if (match.info?.players) {
      for (const roster of Object.values(match.info.players)) {
        for (const pName of roster) {
          const acc = getOrCreateAcc(accMap, pName);
          acc.matches.add(matchId);
          if (!acc.seasons.has(seasonYear)) {
            acc.seasons.set(seasonYear, {
              matches: new Set(),
              runs: 0,
              balls: 0,
              wickets: 0,
              bowlBalls: 0,
              bowlRuns: 0,
            });
          }
          acc.seasons.get(seasonYear)!.matches.add(matchId);
        }
      }
    }

    match.innings.forEach((inn, innIdx) => {
      const innKey = `${matchId}_inn${innIdx}`;
      const matchBowlingWkts = new Map<string, { w: number; r: number }>();

      for (const overObj of inn.overs ?? []) {
        const overNum = overObj.over;
        const phase = overNum < 6 ? 'pp' : overNum < 15 ? 'mid' : 'death';

        for (const del of overObj.deliveries ?? []) {
          const batAcc = getOrCreateAcc(accMap, del.batter);
          const bowlAcc = getOrCreateAcc(accMap, del.bowler);
          batAcc.matches.add(matchId);
          bowlAcc.matches.add(matchId);
          batAcc.batInnings.add(innKey);

          const isWide = (del.extras?.wides ?? 0) > 0;
          const isNoBall = (del.extras?.noballs ?? 0) > 0;
          const isBye = (del.extras?.byes ?? 0) > 0;
          const isLegBye = (del.extras?.legbyes ?? 0) > 0;
          const batterRuns = del.runs?.batter ?? 0;
          const totalRuns = del.runs?.total ?? batterRuns;
          const bowlerConceded = isBye || isLegBye ? 0 : totalRuns;

          if (!isWide) {
            batAcc.ballsFaced += 1;
            batAcc.runs += batterRuns;
            batAcc.inningsScores.set(innKey, (batAcc.inningsScores.get(innKey) ?? 0) + batterRuns);
            if (phase === 'pp') {
              batAcc.ppBalls += 1;
              batAcc.ppRuns += batterRuns;
            } else if (phase === 'mid') {
              batAcc.midBalls += 1;
              batAcc.midRuns += batterRuns;
            } else {
              batAcc.deathBalls += 1;
              batAcc.deathRuns += batterRuns;
            }
          }

          const batSeason = batAcc.seasons.get(seasonYear) ?? {
            matches: new Set([matchId]),
            runs: 0,
            balls: 0,
            wickets: 0,
            bowlBalls: 0,
            bowlRuns: 0,
          };
          if (!isWide) {
            batSeason.balls += 1;
            batSeason.runs += batterRuns;
          }
          batAcc.seasons.set(seasonYear, batSeason);

          const bowlSeason = bowlAcc.seasons.get(seasonYear) ?? {
            matches: new Set([matchId]),
            runs: 0,
            balls: 0,
            wickets: 0,
            bowlBalls: 0,
            bowlRuns: 0,
          };

          if (!isWide && !isNoBall) {
            bowlAcc.bowlBalls += 1;
            bowlSeason.bowlBalls += 1;
            if (phase === 'pp') bowlAcc.ppBowlBalls += 1;
            else if (phase === 'mid') bowlAcc.midBowlBalls += 1;
            else bowlAcc.deathBowlBalls += 1;
          }
          bowlAcc.bowlRuns += bowlerConceded;
          bowlSeason.bowlRuns += bowlerConceded;
          if (phase === 'pp') bowlAcc.ppBowlRuns += bowlerConceded;
          else if (phase === 'mid') bowlAcc.midBowlRuns += bowlerConceded;
          else bowlAcc.deathBowlRuns += bowlerConceded;

          const bKey = del.bowler.trim().toLowerCase();
          const curMatchBowl = matchBowlingWkts.get(bKey) ?? { w: 0, r: 0 };
          curMatchBowl.r += bowlerConceded;

          const batterProfile = playerByLowerName.get(del.batter.trim().toLowerCase());
          const isLeftHandBatter = batterProfile?.battingHand === 'Left-hand';
          if (!isWide && !isNoBall && batterProfile) {
            if (isLeftHandBatter) {
              bowlAcc.vsLeftBalls += 1;
              bowlAcc.vsLeftRuns += bowlerConceded;
            } else {
              bowlAcc.vsRightBalls += 1;
              bowlAcc.vsRightRuns += bowlerConceded;
            }
          }

          for (const wkt of del.wickets ?? []) {
            if (wkt.player_out) {
              const outAcc = getOrCreateAcc(accMap, wkt.player_out);
              outAcc.dismissals += 1;
            }
            if (wkt.kind && wkt.kind !== 'run out' && wkt.kind !== 'retired hurt' && wkt.kind !== 'retired out') {
              bowlAcc.wickets += 1;
              bowlSeason.wickets += 1;
              curMatchBowl.w += 1;
              if (phase === 'pp') bowlAcc.ppBowlWkts += 1;
              else if (phase === 'mid') bowlAcc.midBowlWkts += 1;
              else bowlAcc.deathBowlWkts += 1;

              if (batterProfile) {
                if (isLeftHandBatter) bowlAcc.vsLeftWkts += 1;
                else bowlAcc.vsRightWkts += 1;
              }
            }
          }

          matchBowlingWkts.set(bKey, curMatchBowl);
          bowlAcc.seasons.set(seasonYear, bowlSeason);
        }
      }

      for (const [bKey, perf] of matchBowlingWkts.entries()) {
        const bowlAcc = accMap.get(bKey);
        if (!bowlAcc) continue;
        if (
          perf.w > bowlAcc.bestWkts ||
          (perf.w === bowlAcc.bestWkts && perf.r < bowlAcc.bestRuns)
        ) {
          bowlAcc.bestWkts = perf.w;
          bowlAcc.bestRuns = perf.r;
        }
      }
    });
  });

  let matchedCount = 0;
  const nowIso = new Date().toISOString().slice(0, 10);

  const updatedPlayers = existingPlayers.map((player) => {
    const acc = accMap.get(player.name.trim().toLowerCase());
    if (!acc) return player;
    matchedCount++;

    let hs = 0;
    let fifties = 0;
    let hundreds = 0;
    for (const sc of acc.inningsScores.values()) {
      if (sc > hs) hs = sc;
      if (sc >= 100) hundreds++;
      else if (sc >= 50) fifties++;
    }

    const battingAvg =
      acc.dismissals > 0 ? Number((acc.runs / acc.dismissals).toFixed(2)) : acc.runs > 0 ? acc.runs : null;
    const strikeRate =
      acc.ballsFaced > 0 ? Number(((acc.runs / acc.ballsFaced) * 100).toFixed(2)) : null;
    const economy =
      acc.bowlBalls > 0 ? Number(((acc.bowlRuns / acc.bowlBalls) * 6).toFixed(2)) : null;
    const bowlingAvg =
      acc.wickets > 0 ? Number((acc.bowlRuns / acc.wickets).toFixed(2)) : null;
    const bowlingStrikeRate =
      acc.wickets > 0 ? Number((acc.bowlBalls / acc.wickets).toFixed(2)) : null;

    const historicalStats = {
      ...player.historicalStats,
      matches: acc.matches.size,
      innings: acc.batInnings.size,
      runs: acc.runs,
      battingAvg,
      strikeRate,
      highestScore: acc.inningsScores.size > 0 ? String(hs) : null,
      fifties,
      hundreds,
      wickets: acc.wickets,
      bowlingAvg,
      economy,
      bowlingStrikeRate,
      bestBowling:
        acc.bestWkts > 0 || acc.bowlBalls > 0
          ? `${acc.bestWkts}/${acc.bestRuns === 999 ? 0 : acc.bestRuns}`
          : null,
      recentSeasons: Array.from(acc.seasons.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([season, s]) => ({
          season,
          matches: s.matches.size,
          runs: s.runs,
          strikeRate: s.balls > 0 ? Number(((s.runs / s.balls) * 100).toFixed(2)) : null,
          wickets: s.wickets,
          economy: s.bowlBalls > 0 ? Number(((s.bowlRuns / s.bowlBalls) * 6).toFixed(2)) : null,
        })),
      phaseStats: {
        powerplay:
          acc.ppBalls > 0 || acc.ppBowlBalls > 0
            ? {
                balls: acc.ppBalls || acc.ppBowlBalls,
                runs: acc.ppRuns,
                strikeRate:
                  acc.ppBalls > 0 ? Number(((acc.ppRuns / acc.ppBalls) * 100).toFixed(2)) : null,
                wickets: acc.ppBowlWkts,
                economy:
                  acc.ppBowlBalls > 0
                    ? Number(((acc.ppBowlRuns / acc.ppBowlBalls) * 6).toFixed(2))
                    : null,
              }
            : null,
        middle:
          acc.midBalls > 0 || acc.midBowlBalls > 0
            ? {
                balls: acc.midBalls || acc.midBowlBalls,
                runs: acc.midRuns,
                strikeRate:
                  acc.midBalls > 0 ? Number(((acc.midRuns / acc.midBalls) * 100).toFixed(2)) : null,
                wickets: acc.midBowlWkts,
                economy:
                  acc.midBowlBalls > 0
                    ? Number(((acc.midBowlRuns / acc.midBowlBalls) * 6).toFixed(2))
                    : null,
              }
            : null,
        death:
          acc.deathBalls > 0 || acc.deathBowlBalls > 0
            ? {
                balls: acc.deathBalls || acc.deathBowlBalls,
                runs: acc.deathRuns,
                strikeRate:
                  acc.deathBalls > 0
                    ? Number(((acc.deathRuns / acc.deathBalls) * 100).toFixed(2))
                    : null,
                wickets: acc.deathBowlWkts,
                economy:
                  acc.deathBowlBalls > 0
                    ? Number(((acc.deathBowlRuns / acc.deathBowlBalls) * 6).toFixed(2))
                    : null,
              }
            : null,
      },
      matchupStats: {
        vsPace: player.historicalStats.matchupStats.vsPace,
        vsSpin: player.historicalStats.matchupStats.vsSpin,
        vsLeftHand:
          acc.vsLeftBalls > 0
            ? {
                balls: acc.vsLeftBalls,
                runs: acc.vsLeftRuns,
                dismissals: acc.vsLeftWkts,
                economy: Number(((acc.vsLeftRuns / acc.vsLeftBalls) * 6).toFixed(2)),
              }
            : null,
        vsRightHand:
          acc.vsRightBalls > 0
            ? {
                balls: acc.vsRightBalls,
                runs: acc.vsRightRuns,
                dismissals: acc.vsRightWkts,
                economy: Number(((acc.vsRightRuns / acc.vsRightBalls) * 6).toFixed(2)),
              }
            : null,
      },
      dataProvenance: {
        source: 'Cricsheet Ball-by-Ball Match JSON (https://cricsheet.org/)',
        license: 'Open Data Commons Attribution / Cricsheet Terms',
        status: 'cricsheet-imported' as const,
        lastUpdated: nowIso,
        notes: `Computed from ${acc.matches.size} imported Cricsheet match(es).`,
      },
    };

    const derivedRatings = buildDerivedRatings({
      role: player.role,
      battingHand: player.battingHand,
      bowlingCategory: player.bowlingCategory,
      battingHint: player.derivedRatings.batting,
      bowlingHint: player.derivedRatings.bowling,
      fieldingHint: player.derivedRatings.fielding,
      recentForm: player.derivedRatings.recentForm,
      historicalStats,
      isFromCricsheet: true,
    });

    return {
      ...player,
      historicalStats,
      derivedRatings,
    };
  });

  return { updatedPlayers, matchedCount, processedMatches };
}

export function findVenueById(venues: readonly Venue[], id: string): Venue {
  return venues.find((v) => v.id === id) ?? venues[0];
}
