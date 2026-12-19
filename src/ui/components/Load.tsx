import type { WeightUnit } from '../../domain/types';
import { clean } from '../../lib/numbers';

/** "5×5 **100** kg": sets and reps muted, the weight bold. Used wherever a lift's load is listed. */
export function Load({
  sets,
  reps,
  weight,
  unit,
  class: cls,
}: {
  sets: number;
  reps: number;
  weight: number;
  unit: WeightUnit;
  class?: string;
}) {
  return (
    <span class={cls ? `load ${cls}` : 'load'}>
      <span class="load-sets">
        {sets}×{reps}
      </span>{' '}
      {weight > 0 ? (
        <>
          <strong>{clean(weight)}</strong> {unit}
        </>
      ) : (
        <strong>Bodyweight</strong>
      )}
    </span>
  );
}
