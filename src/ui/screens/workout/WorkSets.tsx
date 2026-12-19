import { useState } from 'preact/hooks';
import { useStore } from '../../../app/context';
import { loadLabel } from '../../../domain/plates';
import { atWorkWeight, hasSetWeights, setWeightOf } from '../../../domain/sets';
import type { Session, SessionLift } from '../../../domain/types';
import { displayNumber, formatReps, formatWeight } from '../../../lib/format';
import { deviceFlag } from '../../../platform/env';
import { haptic } from '../../../platform/haptics';
import { Icon } from '../../components/Icon';
import { Load } from '../../components/Load';
import { ActionRow } from '../../components/layout';
import { SetButton, SetRow } from '../../components/SetButton';
import { useLongPress } from '../../hooks/useLongPress';
import { useWarmupSets, WarmupRows } from './Warmups';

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
  onMenu,
  onAdd,
}: {
  session: Session;
  onOpenLift: (liftId: string) => void;
  onPickReps: (ref: SetRef) => void;
  /** Opens the exercise's menu (replace, skip). */
  onMenu: (entry: number) => void;
  onAdd: () => void;
}) {
  const store = useStore();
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
      {session.lifts.map((entry, e) => (
        <ExerciseCard
          key={entry.id}
          entry={entry}
          index={e}
          onOpenLift={onOpenLift}
          onPickReps={onPickReps}
          onMenu={() => onMenu(e)}
        />
      ))}
      {store.canAddToWorkout && (
        <div class="list">
          <ActionRow icon="plus" label="Add exercise" onClick={onAdd} />
        </div>
      )}
    </>
  );
}

/** One exercise in the workout: its header (tap for details, ⋯ or press and hold for more), warmups, and work sets. */
function ExerciseCard({
  entry,
  index,
  onOpenLift,
  onPickReps,
  onMenu,
}: {
  entry: SessionLift;
  index: number;
  onOpenLift: (liftId: string) => void;
  onPickReps: (ref: SetRef) => void;
  onMenu: () => void;
}) {
  const store = useStore();
  const { unit, plates, warmupsEnabled } = store.settings;
  const last = store.lastEntry(entry.liftId);
  const bar = store.lift(entry.liftId)?.barWeight ?? 0;
  const head = useLongPress(
    () => onOpenLift(entry.liftId),
    () => {
      haptic();
      onMenu();
    },
  );

  if (entry.skipped) {
    return (
      <section class="exercise skipped" aria-label={entry.name}>
        <div class="exercise-head">
          <span class="name">{entry.name}</span>
          <span class="skipped-tag">Skipped</span>
          <button type="button" class="icon-btn muted exercise-more" aria-label={`${entry.name} options`} onClick={onMenu}>
            <Icon name="more" />
          </button>
        </div>
        <div class="skipped-line">
          <span class="grow">Not today. It stays at {formatWeight(entry.weight, unit)} for next time.</span>
          <button type="button" class="btn pill small" onClick={() => store.skipLift(index, false)}>
            Undo
          </button>
        </div>
      </section>
    );
  }

  return (
    <section class="exercise" aria-label={entry.name}>
      <div class="exercise-head">
        <button type="button" class="exercise-open" {...head}>
          <span class="name">{entry.name}</span>
          <Load class="target" sets={entry.sets.length} reps={entry.targetReps} weight={entry.weight} unit={unit} />
          <span class="chev" aria-hidden="true">
            ›
          </span>
        </button>
        <button type="button" class="icon-btn muted exercise-more" aria-label={`${entry.name} options`} onClick={onMenu}>
          <Icon name="more" />
        </button>
      </div>
      <p class="exercise-plates">{loadLabel(entry.weight, bar, unit, plates)}</p>
      {last && (
        <p class="last-time">
          Last time: {formatWeight(last.weight, unit)} · {formatReps(last.sets)}
        </p>
      )}
      {warmupsEnabled && <InlineWarmups entry={entry} index={index} />}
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
                store.tapSet(index, s);
              }}
              onLongPress={() => {
                haptic();
                onPickReps({ entry: index, set: s });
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
}

/** "Warmup 2/4" above the work sets; opens to the tickable warmup rows and closes after the last one. */
function InlineWarmups({ entry, index }: { entry: SessionLift; index: number }) {
  const store = useStore();
  const { unit } = store.settings;
  const { sets, bar } = useWarmupSets(entry);
  const [open, setOpen] = useState(false);
  if (sets.length === 0) return null;
  const done = entry.warmupsDone.filter((i) => i < sets.length).length;
  const complete = done === sets.length;
  const next = sets.find((_, i) => !entry.warmupsDone.includes(i));
  const listId = `warmups-${entry.id}`;
  return (
    <div class={`warmup-inline${open ? ' open' : ''}${complete ? ' complete' : ''}`}>
      <button
        type="button"
        class="warmup-toggle"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`${entry.name} warmup, ${done} of ${sets.length} done`}
        onClick={() => setOpen(!open)}
      >
        <span class={complete ? 'check small done' : done > 0 ? 'check small partial' : 'check small'} aria-hidden="true">
          {complete && <Icon name="check" size={12} />}
        </span>
        <span class="warmup-title">
          Warmup{' '}
          <span class="num">
            {done}/{sets.length}
          </span>
        </span>
        <span class="warmup-next grow">
          {complete ? 'Done' : next ? `Next ${next.reps} × ${formatWeight(next.weight, unit)}` : ''}
        </span>
        <Icon name="down" size={18} class="warmup-chev" />
      </button>
      {open && (
        <div class="list warmup-list" id={listId}>
          <WarmupRows
            entry={entry}
            index={index}
            sets={sets}
            bar={bar}
            onTicked={(allDone) => {
              if (allDone) setOpen(false);
            }}
          />
        </div>
      )}
    </div>
  );
}
