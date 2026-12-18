/** Planning the next workout from Today: adjust its weights, or move it to another day. */

import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { useStore } from '../../../app/context';
import { LIMITS } from '../../../domain/limits';
import type { Lift } from '../../../domain/types';
import { isSameDay, startOfDay } from '../../../lib/dates';
import { longDay, WEEKDAY_NAMES } from '../../../lib/format';
import { clamp, clean, parseNumber, tidy } from '../../../lib/numbers';
import { MOVE_DAYS_AHEAD } from '../../../state/store';
import { useEscape } from '../../hooks/useEscape';

function Sheet({
  title,
  id,
  onClose,
  children,
}: {
  title: string;
  id: string;
  onClose: () => void;
  children: ComponentChildren;
}) {
  useEscape(onClose);
  return (
    <div
      class="backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div class="dialog plan-sheet" role="dialog" aria-modal="true" aria-labelledby={id}>
        <h2 id={id}>{title}</h2>
        {children}
      </div>
    </div>
  );
}

/** Each lift's weight for the next workout, with ± one loading step or typed. Saving changes the program's weights. */
export function AdjustWeightsSheet({ lifts, onClose }: { lifts: readonly Lift[]; onClose: () => void }) {
  const store = useStore();
  const step = store.loadingStep;
  const unique = lifts.filter((l, i) => lifts.findIndex((x) => x.id === l.id) === i);
  const [texts, setTexts] = useState<Record<string, string>>(() =>
    Object.fromEntries(unique.map((l) => [l.id, clean(l.weight)])),
  );
  const typedWeight = (l: Lift) => parseNumber(texts[l.id] ?? '') ?? l.weight;
  const set = (l: Lift, w: number) =>
    setTexts((all) => ({ ...all, [l.id]: clean(tidy(clamp(w, l.barWeight, LIMITS.weight.max))) }));
  const save = () => {
    store.setLiftWeights(
      Object.fromEntries(unique.map((l) => [l.id, Math.max(l.barWeight, clamp(typedWeight(l), 0, LIMITS.weight.max))])),
    );
    onClose();
  };

  return (
    <Sheet title="Adjust weights" id="adjust-title" onClose={onClose}>
      <p class="dialog-message">Changes the weight for this workout and the ones after it.</p>
      <div class="list plan-weights">
        {unique.map((l) => {
          const value = typedWeight(l);
          return (
            <div key={l.id} class="row plan-weight">
              <span class="grow">
                {l.name}
                {value !== l.weight && (
                  <span class="row-sub">
                    was {clean(l.weight)} {store.unit}
                  </span>
                )}
              </span>
              <button
                type="button"
                class="round-btn"
                aria-label={`Decrease ${l.name}`}
                disabled={value <= l.barWeight}
                onClick={() => set(l, value - step)}
              >
                −
              </button>
              <input
                class="field editable plan-input"
                inputMode="decimal"
                enterKeyHint="done"
                value={texts[l.id] ?? ''}
                aria-label={`${l.name} weight (${store.unit})`}
                onFocus={(e) => e.currentTarget.select()}
                onInput={(e) => setTexts((all) => ({ ...all, [l.id]: e.currentTarget.value }))}
                onBlur={() => set(l, value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                }}
              />
              <button
                type="button"
                class="round-btn"
                aria-label={`Increase ${l.name}`}
                disabled={value >= LIMITS.weight.max}
                onClick={() => set(l, value + step)}
              >
                +
              </button>
            </div>
          );
        })}
      </div>
      <div class="dialog-actions">
        <button type="button" class="btn primary block" onClick={save}>
          Save weights
        </button>
        <button type="button" class="btn block" onClick={onClose}>
          Cancel
        </button>
      </div>
    </Sheet>
  );
}

/** Two weeks of days to move the next workout to; training days are marked. */
export function MoveDaySheet({ current, onClose }: { current: Date | null; onClose: () => void }) {
  const store = useStore();
  const now = store.now();
  const today = startOfDay(new Date(now));
  const { trainingDays, nextDate } = store.data.program;
  const days = Array.from({ length: MOVE_DAYS_AHEAD + 1 }, (_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    return d;
  });
  const pick = (d: Date) => {
    store.moveNextWorkout(d.getTime());
    onClose();
  };

  return (
    <Sheet title="Move to another day" id="move-title" onClose={onClose}>
      <p class="dialog-message">Pick a day for your next workout. The ones after it follow on your training days.</p>
      <div class="move-days" role="group" aria-label="Days">
        {WEEKDAY_NAMES.map((_, i) => {
          const name = WEEKDAY_NAMES[(today.getDay() + i) % 7] ?? '';
          return (
            <span key={name} class="move-weekday" aria-hidden="true">
              {name.slice(0, 1)}
            </span>
          );
        })}
        {days.map((d, i) => {
          const selected = current !== null && isSameDay(d, current);
          const training = trainingDays.includes(d.getDay());
          return (
            <button
              type="button"
              key={d.getTime()}
              class={training ? 'move-day training' : 'move-day'}
              aria-pressed={selected}
              aria-label={`${i === 0 ? 'Today, ' : i === 1 ? 'Tomorrow, ' : ''}${longDay(d)}${training ? ' (training day)' : ''}`}
              onClick={() => pick(d)}
            >
              {d.getDate()}
            </button>
          );
        })}
      </div>
      <p class="move-legend muted small">
        <span class="move-dot" aria-hidden="true" /> Training day
      </p>
      <div class="dialog-actions">
        {nextDate !== undefined && (
          <button
            type="button"
            class="btn block"
            onClick={() => {
              store.moveNextWorkout(null);
              onClose();
            }}
          >
            Back to my training days
          </button>
        )}
        <button type="button" class="btn block" onClick={onClose}>
          Cancel
        </button>
      </div>
    </Sheet>
  );
}
