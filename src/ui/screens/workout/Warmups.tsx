import { useStore } from '../../../app/context';
import { isBodyweightExercise } from '../../../content/coaching';
import { loadLabel } from '../../../domain/plates';
import type { Session, SessionLift } from '../../../domain/types';
import { type WarmupSet, warmupSets } from '../../../domain/warmups';
import { formatWeight } from '../../../lib/format';
import { haptic } from '../../../platform/haptics';
import { Icon } from '../../components/Icon';

/** The warmup sets for one exercise today (none when warmups are off or not needed). */
export function useWarmupSets(entry: SessionLift): { sets: WarmupSet[]; bar: number } {
  const store = useStore();
  const { unit, plates } = store.settings;
  const lift = store.lift(entry.liftId);
  return { sets: lift ? warmupSets(lift, entry.weight, unit, plates) : [], bar: lift?.barWeight ?? 0 };
}

/**
 * Tickable warmup rows for one exercise. `onTicked` hears whether ticking finished them all
 * (the inline view collapses then).
 */
export function WarmupRows({
  entry,
  index,
  sets,
  bar,
  onTicked,
}: {
  entry: SessionLift;
  /** The exercise's position in the workout. */
  index: number;
  sets: readonly WarmupSet[];
  bar: number;
  onTicked?: (allDone: boolean) => void;
}) {
  const store = useStore();
  const { unit, plates } = store.settings;
  return (
    <>
      {sets.map((w, i) => {
        const done = entry.warmupsDone.includes(i);
        return (
          <button
            type="button"
            key={i}
            class="row warmup-row"
            aria-pressed={done}
            onClick={() => {
              haptic();
              store.toggleWarmup(index, i, sets.length);
              onTicked?.(!done && entry.warmupsDone.filter((d) => d !== i && d < sets.length).length + 1 === sets.length);
            }}
          >
            <span class={done ? 'check done' : 'check'}>{done && <Icon name="check" size={16} />}</span>
            <span class="grow num">
              {w.reps} × {formatWeight(w.weight, unit)}
            </span>
            <span class="value small">{loadLabel(w.weight, bar, unit, plates)}</span>
          </button>
        );
      })}
    </>
  );
}

/** Warmup sets for each exercise, ticked off as you go. */
export function Warmups({ session }: { session: Session }) {
  return (
    <>
      {session.lifts.map((entry, e) => (entry.skipped ? null : <ExerciseWarmups key={entry.id} entry={entry} index={e} />))}
      <p class="footnote">No rest between warmup sets. A short rest starts when you tick an exercise's last one.</p>
    </>
  );
}

function ExerciseWarmups({ entry, index }: { entry: SessionLift; index: number }) {
  const store = useStore();
  const { unit } = store.settings;
  const lift = store.lift(entry.liftId);
  const { sets, bar } = useWarmupSets(entry);
  return (
    <section class="exercise" aria-label={`${entry.name} warmup`}>
      <h2 class="exercise-head">
        <span class="name">{entry.name}</span>
      </h2>
      {sets.length === 0 ? (
        <p class="muted small">
          {lift?.warmupStyle === 'none'
            ? 'Warmups are off for this exercise.'
            : entry.weight === 0 || isBodyweightExercise(entry.name)
              ? 'No warmup sets for bodyweight work. A few easy reps first are a good idea.'
              : `No warmup needed at ${formatWeight(entry.weight, unit)}. If you like, do a light set or two first.`}
        </p>
      ) : (
        <div class="list">
          <WarmupRows entry={entry} index={index} sets={sets} bar={bar} />
        </div>
      )}
    </section>
  );
}
