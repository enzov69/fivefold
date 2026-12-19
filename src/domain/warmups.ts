/**
 * Warmup sets: two light sets, then evenly spaced ramp sets up to the work weight.
 * At least three ramp sets, more for heavy weights so no jump exceeds ~20 kg / 45 lb.
 * Reps drop as the weight climbs so warmups don't tire you. Every weight is loadable
 * with your plates and rounded to 5 kg / 10 lb steps so it's quick to change.
 */

import { EPSILON, roundDown } from '../lib/numbers';
import { loadableAtOrBelow, loadingStep } from './plates';
import type { Lift, WeightUnit } from './types';
import { UNITS } from './units';

export interface WarmupSet {
  weight: number;
  reps: number;
}

const MIN_RAMP_SETS = 3;
const MAX_RAMP_SETS = 6;

export function warmupSets(
  lift: Pick<Lift, 'barWeight' | 'warmupStyle'>,
  workWeight: number,
  unit: WeightUnit,
  plates: readonly number[],
): WarmupSet[] {
  const u = UNITS[unit];
  const available = plates.length ? plates : u.defaultPlates;
  const bar = lift.barWeight;
  let start: number;
  switch (lift.warmupStyle) {
    case 'none':
      return [];
    case 'emptyBar':
      start = bar;
      break;
    case 'fromFloor':
      start = loadableAtOrBelow(Math.max(bar, u.floorStart), bar, available);
      break;
  }
  if (workWeight - start <= u.minimumJump + EPSILON) return [];

  const step = Math.max(loadingStep(available), u.minimumJump);
  const gap = workWeight - start;
  const build = (rampCount: number): WarmupSet[] => {
    const sets: WarmupSet[] = [
      { weight: start, reps: 5 },
      { weight: start, reps: 5 },
    ];
    let previous = start;
    for (let i = 1; i <= rampCount; i++) {
      const fraction = i / (rampCount + 1);
      const weight = loadableAtOrBelow(start + roundDown(gap * fraction, step), bar, available);
      const reps = fraction < 0.5 ? 5 : fraction < 0.75 ? 3 : 2;
      if (weight >= previous + u.minimumJump - EPSILON && weight <= workWeight - u.minimumJump + EPSILON) {
        sets.push({ weight, reps });
        previous = weight;
      }
    }
    return sets;
  };
  const jumpsOk = (sets: WarmupSet[]) =>
    [...sets.map((s) => s.weight), workWeight].every((w, i, all) => i === 0 || w - (all[i - 1] ?? 0) <= u.maximumJump + EPSILON);

  let count = Math.min(MAX_RAMP_SETS, Math.max(MIN_RAMP_SETS, Math.ceil(gap / u.maximumJump - EPSILON) - 1));
  let sets = build(count);
  while (!jumpsOk(sets) && count < MAX_RAMP_SETS) sets = build(++count);
  return sets;
}
