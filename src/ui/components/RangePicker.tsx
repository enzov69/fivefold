import { RANGES, type Range } from '../../lib/dates';
import { Segmented } from './controls';

const OPTIONS = RANGES.map((value) => ({ value, label: value }));

/** The chart time range: a full-width segmented control, or `compact` small chips for a card header. */
export function RangePicker({
  value,
  onChange,
  compact = false,
}: {
  value: Range;
  onChange: (r: Range) => void;
  compact?: boolean;
}) {
  if (!compact) return <Segmented label="Time range" options={OPTIONS} value={value} onChange={onChange} />;
  return (
    <div class="range-chips" role="group" aria-label="Time range">
      {OPTIONS.map((o) => (
        <button type="button" key={o.value} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          <span class="range-chip">{o.label}</span>
        </button>
      ))}
    </div>
  );
}
