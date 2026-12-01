import { Icon } from './Icon';

export type Direction = 'up' | 'down' | 'same';

/** Compares two weights, ignoring differences smaller than half a loading step (e.g. unit rounding). */
export function direction(now: number, before: number | undefined, step: number): Direction {
  if (before === undefined) return 'same';
  const tolerance = step / 2;
  if (now > before + tolerance) return 'up';
  if (now < before - tolerance) return 'down';
  return 'same';
}

export function TrendIcon({ direction: d }: { direction: Direction }) {
  if (d === 'same') return null;
  return (
    <span class={d === 'up' ? 'trend up' : 'trend down'}>
      <Icon name={d === 'up' ? 'up' : 'arrowDown'} size={16} label={d === 'up' ? 'Weight goes up' : 'Weight goes down'} />
    </span>
  );
}
