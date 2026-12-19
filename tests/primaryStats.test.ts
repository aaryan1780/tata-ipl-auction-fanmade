import { describe, expect, it } from 'vitest';
import modern from '../data/players-2023-2025.json';
import reference from '../data/reference-player-list.json';
import { getPrimaryStats } from '../src/shared/primaryStats';
import { buildReferencePool } from '../src/shared/referencePlayers';
import type { Player } from '../src/shared/types';
import { spokenPlayerName } from '../src/client/hooks/playerPronunciation';

const players = buildReferencePool(reference[0], modern as Player[], 'modern');

describe('auction player presentation', () => {
  it('uses batting stats for Virat even if he has a bowling style', () => {
    const virat = players.find(p => p.name === 'Virat Kohli')!;
    expect(getPrimaryStats({ ...virat, bowlingCategory: 'pace' }).title).toBe('Batting');
    expect(getPrimaryStats(virat).tiles[0][0]).toBe('Runs');
  });
  it('shows bowling for bowlers and both skills for all-rounders', () => {
    const noor = players.find(p => p.name === 'Noor Ahmad')!;
    expect(getPrimaryStats(noor).title).toBe('Bowling');
    expect(noor.derivedRatings.overall).toBe(92);
    const allRounder = players.find(p => p.referenceRole === 'All-rounder')!;
    expect(getPrimaryStats(allRounder).tiles.map(t => t[0])).toEqual(['Runs', 'Average', 'Wickets', 'Economy']);
  });
  it('provides an English pronunciation hint for Virat', () => {
    expect(spokenPlayerName('Virat Kohli')).toBe('Viraat Kohlee');
  });
});
