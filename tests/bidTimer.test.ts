import { describe, expect, it } from 'vitest';
import { BID_TIMER_OPTIONS, normalizeBidTimer } from '../src/shared/bidTimer.js';

describe('bid timer', () => {
  it('supports the full set through 20 seconds and clamps out-of-range values', () => {
    for (const seconds of BID_TIMER_OPTIONS) expect(normalizeBidTimer(seconds)).toBe(seconds);
    expect(normalizeBidTimer(20)).toBe(20);
    expect(normalizeBidTimer(99)).toBe(20);
    expect(normalizeBidTimer(0)).toBe(3);
    expect(normalizeBidTimer(NaN)).toBe(10);
  });
});
