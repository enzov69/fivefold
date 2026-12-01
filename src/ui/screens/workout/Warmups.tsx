import { useStore } from '../../../app/context';
import { isBodyweightExercise } from '../../../content/coaching';
import { loadLabel } from '../../../domain/plates';
import type { Session } from '../../../domain/types';
import { warmupSets } from '../../../domain/warmups';
import { formatWeight } from '../../../lib/format';
import { haptic } from '../../../platform/haptics';
import { Icon } from '../../components/Icon';

/** Warmup sets for each exercise, ticked off as you go. */
export function Warmups({ session }: { session: Session }) {
  const store = useStore();
  const { unit, plates } = store.settings;
  return (
    <>
      {session.lifts.map((entry, e) => {
        const lift = store.lift(entry.liftId);
        const sets = lift ? warmupSets(lift, entry.weight, unit, plates) : [];
        const bar = lift?.barWeight ?? 0;
        return (
          <section class="exercise" key={entry.id} aria-label={`${entry.name} warmup`}>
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
                {sets.map((w, i) => {
                  const done = entry.warmupsDone.includes(i);
                  return (
                    <button
                      type="button"
                      key={i}
                      class="row"
                      aria-pressed={done}
                      onClick={() => {
                        haptic();
                        store.toggleWarmup(e, i, sets.length);
                      }}
                    >
                      <span class={done ? 'check done' : 'check'}>
                        <Icon name={done ? 'check' : 'plus'} />
                      </span>
                      <span class="grow num">
                        {w.reps} × {formatWeight(w.weight, unit)}
                      </span>
                      <span class="value small">{loadLabel(w.weight, bar, unit, plates)}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
      <p class="footnote">No rest between warmup sets. A short rest starts when you tick an exercise's last one.</p>
    </>
  );
}
