import { useStore } from '../../../app/context';
import { loadLabel } from '../../../domain/plates';
import { atWorkWeight, hasSetWeights, setWeightOf } from '../../../domain/sets';
import type { Session } from '../../../domain/types';
import { displayNumber, formatReps, formatWeight } from '../../../lib/format';
import { clean } from '../../../lib/numbers';
import { haptic } from '../../../platform/haptics';
import { SetButton } from '../../components/SetButton';

export interface SetRef {
  entry: number;
  set: number;
}

/** The work sets of every exercise: tap to log, long-press to pick reps. */
export function WorkSets({
  session,
  onOpenLift,
  onPickReps,
}: {
  session: Session;
  onOpenLift: (liftId: string) => void;
  onPickReps: (ref: SetRef) => void;
}) {
  const store = useStore();
  const { unit, plates } = store.settings;
  return (
    <>
      {session.lifts.map((entry, e) => {
        const last = store.lastEntry(entry.liftId);
        const bar = store.lift(entry.liftId)?.barWeight ?? 0;
        return (
          <section class="exercise" key={entry.id} aria-label={entry.name}>
            <button type="button" class="exercise-head" onClick={() => onOpenLift(entry.liftId)}>
              <span class="name">{entry.name}</span>
              <span class="target">
                <span class="muted">
                  {entry.sets.length}×{entry.targetReps}
                </span>{' '}
                <strong>{clean(entry.weight)}</strong> {unit}
              </span>
              <span class="chev" aria-hidden="true">
                ›
              </span>
            </button>
            <p class="exercise-plates">{loadLabel(entry.weight, bar, unit, plates)}</p>
            {last && (
              <p class="last-time">
                Last time: {formatWeight(last.weight, unit)} · {formatReps(last.sets)}
              </p>
            )}
            <div class={hasSetWeights(entry) ? 'set-row with-set-weights' : 'set-row'}>
              {entry.sets.map((reps, s) => {
                const own = !atWorkWeight(entry, s);
                const button = (
                  <SetButton
                    key={s}
                    reps={reps}
                    target={entry.targetReps}
                    label={`${entry.name} set ${s + 1} of ${entry.sets.length}${own ? ` at ${formatWeight(setWeightOf(entry, s), unit)}` : ''}`}
                    onTap={() => {
                      haptic();
                      store.tapSet(e, s);
                    }}
                    onLongPress={() => {
                      haptic();
                      onPickReps({ entry: e, set: s });
                    }}
                  />
                );
                if (!hasSetWeights(entry)) return button;
                return (
                  <span class="set-cell" key={s}>
                    {button}
                    <span class="set-weight-label num" aria-hidden="true">
                      {own ? displayNumber(setWeightOf(entry, s)) : ''}
                    </span>
                  </span>
                );
              })}
            </div>
          </section>
        );
      })}
      <p class="footnote">
        Tap a set when you finish it; tap again to take off a rep. Press and hold a set to choose the reps or change that set's
        weight.
      </p>
    </>
  );
}
