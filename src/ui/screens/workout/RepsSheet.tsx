import { useState } from 'preact/hooks';
import { LIMITS } from '../../../domain/limits';
import type { WeightUnit } from '../../../domain/types';
import { formatWeight } from '../../../lib/format';
import { EPSILON, tidy } from '../../../lib/numbers';

/** This set's weight, adjustable a loading step at a time (e.g. for a lighter back-off set). */
export interface SetWeightControl {
  /** The set's weight now. */
  weight: number;
  /** The exercise's work weight today. */
  workWeight: number;
  step: number;
  unit: WeightUnit;
  /** null puts the set back at the work weight. */
  onChange: (weight: number | null) => void;
}

/**
 * Long-press a set to log an exact rep count without tapping down through the numbers,
 * including reps beyond the target, and to change that one set's weight.
 */
export function RepsSheet({
  title,
  target,
  current,
  weight,
  onPick,
  onClose,
}: {
  title: string;
  target: number;
  current: number | null;
  weight?: SetWeightControl;
  onPick: (reps: number | null) => void;
  onClose: () => void;
}) {
  const [weightChanged, setWeightChanged] = useState(false);
  const choices = Array.from({ length: target + 1 }, (_, i) => target - i);
  const extras = Array.from({ length: LIMITS.extraReps }, (_, i) => target + 1 + i);
  const repButton = (n: number) => (
    <button
      type="button"
      key={n}
      class={`set-btn ${n > target ? 'full extra' : n === target ? 'full' : n > 0 ? 'partial' : 'zero'}`}
      aria-pressed={current === n}
      aria-label={`${n} reps`}
      onClick={() => onPick(n)}
    >
      {n}
    </button>
  );
  return (
    <div
      class="backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
    >
      <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="reps-title">
        <h2 id="reps-title">{title}</h2>
        <p class="dialog-message">How many reps did you get?</p>
        <div class="reps-grid" role="group" aria-label="Reps">
          {choices.map(repButton)}
        </div>
        <div class="reps-grid reps-extra" role="group" aria-label="More reps than planned">
          {extras.map(repButton)}
        </div>
        {weight && (
          <SetWeight
            {...weight}
            onChange={(w) => {
              setWeightChanged(true);
              weight.onChange(w);
            }}
          />
        )}
        <div class="dialog-actions">
          {current !== null && (
            <button type="button" class="btn block" onClick={() => onPick(null)}>
              Clear set
            </button>
          )}
          <button type="button" class="btn block" onClick={onClose} autoFocus>
            {weightChanged ? 'Done' : 'Cancel'}
          </button>
        </div>
      </div>
    </div>
  );
}

function SetWeight({ weight, workWeight, step, unit, onChange }: SetWeightControl) {
  const differs = Math.abs(weight - workWeight) > EPSILON;
  const change = (delta: number) => {
    const next = tidy(Math.min(LIMITS.weight.max, Math.max(LIMITS.weight.min, weight + delta)));
    onChange(Math.abs(next - workWeight) < EPSILON ? null : next);
  };
  return (
    <div class="set-weight-editor" role="group" aria-label="This set's weight">
      <div class="set-weight-row">
        <button
          type="button"
          class="round-btn"
          aria-label={`Lighter by ${formatWeight(step, unit)}`}
          disabled={weight <= LIMITS.weight.min}
          onClick={() => change(-step)}
        >
          −
        </button>
        <span class="set-weight-value" aria-live="polite">
          <strong class="num">{formatWeight(weight, unit)}</strong>
          <span class="tiny muted">{differs ? 'this set only' : 'work weight'}</span>
        </span>
        <button
          type="button"
          class="round-btn"
          aria-label={`Heavier by ${formatWeight(step, unit)}`}
          disabled={weight >= LIMITS.weight.max}
          onClick={() => change(step)}
        >
          +
        </button>
      </div>
      {differs && (
        <button type="button" class="btn text small" onClick={() => onChange(null)}>
          Back to work weight ({formatWeight(workWeight, unit)})
        </button>
      )}
    </div>
  );
}
