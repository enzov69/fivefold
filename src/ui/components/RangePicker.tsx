import { RANGES, type Range } from '../../lib/dates';
import { Segmented } from './controls';

const OPTIONS = RANGES.map((value) => ({ value, label: value }));

export function RangePicker({ value, onChange }: { value: Range; onChange: (r: Range) => void }) {
  return <Segmented label="Time range" options={OPTIONS} value={value} onChange={onChange} />;
}
