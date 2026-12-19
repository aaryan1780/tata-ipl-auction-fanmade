export const BID_TIMER_OPTIONS = [20, 15, 10, 7, 5, 3] as const;

export function normalizeBidTimer(seconds: number): number {
  if (!Number.isFinite(seconds)) return 10;
  return BID_TIMER_OPTIONS.reduce<number>((best, option) =>
    Math.abs(option - seconds) < Math.abs(best - seconds) ? option : best, 10);
}
