import type { Player } from './types.js';

export function getPrimaryStats(player: Player) {
  const role = player.referenceRole ?? (player.isWicketkeeper || player.role === 'Wicketkeeper' ? 'Wicket-keeper'
    : player.role.includes('all-rounder') ? 'All-rounder'
    : /bowler|spinner/i.test(player.role) ? 'Bowler' : 'Batter');
  const stats = player.domesticT20Stats ?? player.internationalT20Stats ?? player.historicalStats;
  const scope = player.domesticT20Stats ? 'SMAT career' : player.internationalT20Stats ? 'T20I career' : 'IPL career';
  const reference = !stats.matches ? player.referenceTotals : undefined;
  const batting = [['Runs', stats.runs], ['Average', stats.battingAvg], ['Strike rate', stats.strikeRate], ['Highest score', stats.highestScore]] as const;
  const bowling = [['Wickets', stats.wickets], ['Economy', stats.economy], ['Bowling avg', stats.bowlingAvg], ['Best bowling', stats.bestBowling]] as const;
  if (reference) {
    const tiles = role === 'Bowler' ? [['Wickets', reference.wickets], ['Matches', reference.matches]]
      : role === 'All-rounder' ? [['Runs', reference.runs], ['Wickets', reference.wickets], ['Matches', reference.matches]]
      : [['Runs', reference.runs], ['Matches', reference.matches]];
    return { title: role === 'Wicket-keeper' ? 'Wicket-keeper · batting' : role === 'All-rounder' ? 'All-rounding' : role === 'Bowler' ? 'Bowling' : 'Batting', scope: 'Reference list', tiles };
  }
  if (role === 'Wicket-keeper') {
    const keeping = [['Catches', stats.catches ?? null], ['Stumpings', stats.stumpings ?? null]] as const;
    const hasKeeping = keeping.some(([, value]) => value !== null);
    return { title: hasKeeping ? 'Wicket-keeping & batting' : 'Wicket-keeper · batting', scope, tiles: hasKeeping ? [...keeping, ...batting.slice(0, 2)] : batting };
  }
  if (role === 'All-rounder') return { title: 'All-rounding', scope, tiles: [batting[0], batting[1], bowling[0], bowling[1]] };
  return role === 'Bowler' ? { title: 'Bowling', scope, tiles: bowling } : { title: 'Batting', scope, tiles: batting };
}
