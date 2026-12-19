import { AUCTION_MODE_RULES } from './constants.js';
import { isViableBowler } from './squadValidator.js';
import type { AuctionMode, Player } from './types.js';

/** Minimum extra domestic players needed to form a legal starting lineup.
 * Existing players may be left on the bench. New players are assumed to cover
 * one specialist role each, making this a conservative estimate.
 */
export function minimumLineupAdditions(players: readonly Player[], mode: AuctionMode): number {
  const rules = AUCTION_MODE_RULES[mode];
  const size = rules.playingXISize;
  const minBowlers = Math.ceil(rules.matchOvers / rules.maxOversPerBowler);
  const needKeeper = mode !== 'sprint5';
  // Bits store selected count, bowling options, keeper present and overseas count.
  const states = new Set<number>([0]);
  for (const player of players) {
    const bowler = Number(isViableBowler(player));
    const keeper = Number(player.isWicketkeeper);
    const overseas = Number(player.isOverseas);
    for (const key of [...states]) {
      const count = key & 15;
      const bowls = (key >> 4) & 7;
      const hasKeeper = (key >> 7) & 1;
      const os = (key >> 8) & 7;
      if (count >= size || os + overseas > rules.maxOverseasXI) continue;
      states.add((count + 1) | (Math.min(minBowlers, bowls + bowler) << 4) |
        (Math.max(hasKeeper, keeper) << 7) | ((os + overseas) << 8));
    }
  }
  let best = size;
  for (const key of states) {
    const count = key & 15;
    const bowls = (key >> 4) & 7;
    const hasKeeper = (key >> 7) & 1;
    const remaining = size - count;
    const missingRoles = Math.max(0, minBowlers - bowls) + Number(needKeeper && !hasKeeper);
    if (missingRoles <= remaining) best = Math.min(best, remaining);
  }
  return best;
}
