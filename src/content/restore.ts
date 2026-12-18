/** Wording for restore confirmations. */

import type { Session } from '../domain/types';
import { plural } from '../lib/format';

/** Restoring replaces everything, including a workout in progress; say so before it happens. */
export function openWorkoutWarning(active: Session | null): string {
  if (!active) return '';
  const logged = active.lifts.reduce((n, l) => n + l.sets.filter((r) => r !== null).length, 0);
  return ` The workout you have open (${active.workoutName}${logged > 0 ? `, ${plural(logged, 'set')} logged` : ''}) will be discarded.`;
}
