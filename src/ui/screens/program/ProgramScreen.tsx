import { useEffect, useState } from 'preact/hooks';
import { useNav, useStore } from '../../../app/context';
import { workoutTitle } from '../../../domain/defaults';
import { LIMITS } from '../../../domain/limits';
import type { WorkoutTemplate } from '../../../domain/types';
import { formatWeight } from '../../../lib/format';
import { useDialog } from '../../components/Dialog';
import { Icon } from '../../components/Icon';
import { ActionRow, Footnote, PageTitle, SectionAction, SectionTitle } from '../../components/layout';

/** Sunday first, as the stored training days count from Sunday = 0. */
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

export function ProgramScreen() {
  const store = useStore();
  const dialog = useDialog();
  const { program } = store.data;
  const [name, setName] = useState(program.name);
  useEffect(() => setName(program.name), [program.name]);

  const reset = async () => {
    if (store.data.active) {
      await dialog.alert(
        'Finish your workout first',
        'The program can be reset once the workout in progress is finished or discarded.',
      );
      return;
    }
    const ok = await dialog.confirm({
      title: 'Reset program?',
      message: 'Exercises, weights and workouts go back to the starting setup. Your history and body weight log are kept.',
      confirm: 'Reset program',
      destructive: true,
    });
    if (ok) store.resetProgram();
  };

  return (
    <>
      <PageTitle>Program</PageTitle>
      <div class="list">
        <label class="row">
          <span class="grow">Name</span>
          <input
            class="field wide"
            value={name}
            maxLength={LIMITS.nameLength}
            onInput={(e) => setName(e.currentTarget.value)}
            onBlur={() => store.setProgramName(name.trim() || program.name)}
          />
        </label>
      </div>

      <SectionTitle>Training days</SectionTitle>
      <div class="day-chips" role="group" aria-label="Training days">
        {WEEKDAYS.map((d, i) => (
          <button
            type="button"
            key={d}
            class="chip day"
            aria-label={d}
            aria-pressed={program.trainingDays.includes(i)}
            onClick={() => store.toggleTrainingDay(i)}
          >
            {d[0]}
          </button>
        ))}
      </div>
      <Footnote>
        Three days a week with a rest day between suits most people. Days only set the dates shown on Today; the workouts simply
        alternate in order, so a missed day never breaks anything.
      </Footnote>

      {program.workouts.map((w, wi) => (
        <WorkoutSection key={w.id} workout={w} index={wi} />
      ))}

      <div class="list spaced-top">
        <ActionRow icon="plus" label="Add workout" disabled={!store.canAddWorkout} onClick={() => store.addWorkout()} />
      </div>
      {store.data.active && (
        <Footnote>
          Changes to weights also update the workout in progress. Added or removed exercises apply from the next workout.
        </Footnote>
      )}

      <div class="list section-gap">
        <ActionRow danger label="Reset program" onClick={reset} />
      </div>
      <Footnote>Puts the starting exercises, weights and workouts back. Your history is kept.</Footnote>
    </>
  );
}

function WorkoutSection({ workout, index }: { workout: WorkoutTemplate; index: number }) {
  const store = useStore();
  const nav = useNav();
  const dialog = useDialog();
  const { program } = store.data;
  const title = workoutTitle(workout);

  const removeWorkout = async () => {
    const ok = await dialog.confirm({
      title: `Delete ${title}?`,
      message: 'Past workouts stay in your history. Its exercises stay available to add back.',
      confirm: 'Delete workout',
      destructive: true,
    });
    if (ok) store.deleteWorkout(index);
  };

  const removeLift = async (position: number, liftName: string) => {
    const ok = await dialog.confirm({
      title: `Remove ${liftName}?`,
      message: `It comes out of ${title}. Its weight and history are kept.`,
      confirm: 'Remove',
      destructive: true,
    });
    if (ok) store.removeLift(index, position);
  };

  return (
    <section>
      <SectionTitle
        action={
          program.workouts.length > 1 && (
            <SectionAction danger label={`Delete ${title}`} onClick={removeWorkout}>
              Delete
            </SectionAction>
          )
        }
      >
        {title}
        {program.nextIndex === index ? ' · next' : ''}
      </SectionTitle>
      <div class="list">
        {workout.liftIds.map((id, position) => {
          const lift = store.lift(id);
          if (!lift) return null;
          return (
            <div class="row" key={`${id}-${position}`}>
              <button type="button" class="grow row-main" onClick={() => nav.push({ kind: 'lift', id })}>
                <span>{lift.name}</span>
                <span class="row-sub">
                  {lift.sets}×{lift.reps} · {lift.weight > 0 ? formatWeight(lift.weight, store.unit) : 'Bodyweight'}
                </span>
              </button>
              <button
                type="button"
                class="icon-btn"
                aria-label={`Move ${lift.name} up`}
                disabled={position === 0}
                onClick={() => store.moveLift(index, position, -1)}
              >
                <Icon name="up" size={18} />
              </button>
              <button
                type="button"
                class="icon-btn"
                aria-label={`Move ${lift.name} down`}
                disabled={position === workout.liftIds.length - 1}
                onClick={() => store.moveLift(index, position, 1)}
              >
                <Icon name="arrowDown" size={18} />
              </button>
              <button
                type="button"
                class="icon-btn danger"
                aria-label={`Remove ${lift.name} from ${title}`}
                onClick={() => removeLift(position, lift.name)}
              >
                <Icon name="close" size={18} />
              </button>
            </div>
          );
        })}
        <ActionRow
          icon="plus"
          label="Add exercise"
          disabled={!store.canAddLift(index)}
          onClick={() => nav.push({ kind: 'addLift', workoutIndex: index })}
        />
      </div>
    </section>
  );
}
