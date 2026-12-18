import { useState } from 'preact/hooks';
import { useStore } from '../../../app/context';
import { loadLabel } from '../../../domain/plates';
import { atWorkWeight, hasSetWeights, setWeightOf } from '../../../domain/sets';
import type { Session } from '../../../domain/types';
import { displayNumber, formatReps, formatWeight } from '../../../lib/format';
import { deviceFlag } from '../../../platform/env';
import { haptic } from '../../../platform/haptics';
import { Icon } from '../../components/Icon';
import { Load } from '../../components/Load';
import { SetButton, SetRow } from '../../components/SetButton';

const hintSeen = deviceFlag('fivefold-sets-hint-seen');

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
  const [showHint, setShowHint] = useState(() => !hintSeen.get());
  return (
    <>
      {showHint && (
        <div class="hint" role="note">
          <p class="grow">
            <strong>Tap a set</strong> when you finish it; tap again to take off a rep. <strong>Press and hold</strong> to pick
            the reps or change that set's weight.
          </p>
          <button
            type="button"
            class="icon-btn muted"
            aria-label="Hide tip"
            onClick={() => {
              hintSeen.set();
              setShowHint(false);
            }}
          >
            <Icon name="close" size={18} />
          </button>
        </div>
      )}
      {session.lifts.map((entry, e) => {
        const last = store.lastEntry(entry.liftId);
        const bar = store.lift(entry.liftId)?.barWeight ?? 0;
        return (
          <section class="exercise" key={entry.id} aria-label={entry.name}>
            <button type="button" class="exercise-head" onClick={() => onOpenLift(entry.liftId)}>
              <span class="name">{entry.name}</span>
              <Load class="target" sets={entry.sets.length} reps={entry.targetReps} weight={entry.weight} unit={unit} />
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
            <SetRow count={entry.sets.length}>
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
            </SetRow>
          </section>
        );
      })}
    </>
  );
}
