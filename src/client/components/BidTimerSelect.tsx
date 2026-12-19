import { BID_TIMER_OPTIONS, normalizeBidTimer } from '@shared/bidTimer';

export function BidTimerSelect({ value, onChange, disabled = false, id }: {
  value: number; onChange: (seconds: number) => void; disabled?: boolean; id?: string;
}) {
  return <select id={id} aria-label="Bid timer" value={normalizeBidTimer(value)} disabled={disabled}
    onChange={event => onChange(Number(event.target.value))} className="bid-timer-select">
    {BID_TIMER_OPTIONS.map(seconds => <option key={seconds} value={seconds}>{seconds} seconds</option>)}
  </select>;
}
