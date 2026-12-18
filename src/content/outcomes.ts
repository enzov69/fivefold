/** Plain-language wording for what a workout did to each lift. */

import type { LiftOutcome, Outcome, WeightUnit } from '../domain/types';
import { plural } from '../lib/format';
import { clean, EPSILON } from '../lib/numbers';

const w = (weight: number, unit: WeightUnit) => `${clean(weight)} ${unit}`;

/** A miss that reached the deload limit only happens when the weight can't go any lower (the bar). */
const atFloor = (o: Extract<Outcome, { kind: 'missed' }>) => o.limit > 0 && o.streak >= o.limit;

function deloadTip(o: Extract<Outcome, { kind: 'deloaded' }>, unit: WeightUnit): string {
  if (o.deloads >= 2) return 'This lift has stalled more than once: try smaller increments, or 3 sets of 5 instead of 5.';
  if (o.increment > o.step + EPSILON) {
    return `Tip: adding ${w(o.step, unit)} at a time instead of ${w(o.increment, unit)} can keep you progressing longer.`;
  }
  return 'Tip: rest the full 5 minutes before hard sets, sleep and eat enough, and check your form on the Form tab.';
}

export function describeOutcome({ name, outcome: o }: LiftOutcome, unit: WeightUnit): string {
  const who = name ? `${name}: ` : '';
  switch (o.kind) {
    case 'increased':
      return `${who}${clean(o.from)} → ${w(o.to, unit)} next time.`;
    case 'held':
      return `${who}done at ${w(o.weight, unit)}. ${plural(o.remaining, 'more good workout')} before it goes up.`;
    case 'missed':
      if (atFloor(o)) return `${who}${w(o.weight, unit)} again next time (it can't go any lighter).`;
      return o.limit > 0
        ? `${who}${w(o.weight, unit)} again next time (miss ${o.streak} of ${o.limit} before it drops).`
        : `${who}${w(o.weight, unit)} again next time.`;
    case 'deloaded':
      return `${who}missed ${o.after} times in a row, so it drops ${clean(o.from)} → ${w(o.to, unit)} to build back up. ${deloadTip(o, unit)}`;
    case 'skipped':
      return `${who}skipped, no change.`;
    case 'note':
      return o.text;
  }
}

/** Short form for the finish confirmation: what will happen if you finish now. */
export function previewOutcome({ name, outcome: o }: LiftOutcome, unloggedSets: number, unit: WeightUnit): string {
  const missing = unloggedSets > 0 ? `${plural(unloggedSets, 'set')} not logged, so it counts as a miss. ` : '';
  switch (o.kind) {
    case 'skipped':
      return `${name}: nothing logged, so it's skipped and stays at its weight.`;
    case 'deloaded':
      return `${name}: ${missing}That's ${o.after} misses in a row, so it drops to ${w(o.to, unit)}.`;
    case 'missed':
      if (atFloor(o)) return `${name}: ${missing}It stays at ${w(o.weight, unit)} (it can't go any lighter).`;
      return `${name}: ${missing}It stays at ${w(o.weight, unit)}${o.limit > 0 ? ` (miss ${o.streak} of ${o.limit})` : ''}.`;
    default:
      return `${name}: ${describeOutcome({ liftId: '', name: '', outcome: o }, unit)}`;
  }
}
