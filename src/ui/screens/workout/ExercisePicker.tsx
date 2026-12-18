import { useState } from 'preact/hooks';
import { useStore } from '../../../app/context';
import { workoutTitle } from '../../../domain/defaults';
import type { Lift } from '../../../domain/types';
import type { ChangeScope } from '../../../state/store';
import { Segmented, type SegmentOption } from '../../components/controls';
import { Footnote, TopBar } from '../../components/layout';
import { ExerciseChooser } from '../program/ExerciseChooser';

/** What the picker is for: swapping out exercise `entry`, or adding one at the end. */
export type PickerMode = { kind: 'replace'; entry: number } | { kind: 'add' };

/**
 * Full-screen picker over the workout for replacing or adding an exercise, today only or
 * in the program as well.
 */
export function ExercisePicker({ mode, onClose }: { mode: PickerMode; onClose: () => void }) {
  const store = useStore();
  const session = store.data.active;
  const template = store.activeTemplate;
  const [scope, setScope] = useState<ChangeScope>('today');
  if (!session) return null;
  const old = mode.kind === 'replace' ? session.lifts[mode.entry] : undefined;
  if (mode.kind === 'replace' && !old) return null;

  const today = new Set(session.lifts.map((e) => e.liftId));
  const inProgram = new Set(store.data.program.workouts.flatMap((w) => w.liftIds));
  const available = store.data.lifts.filter((l) => !today.has(l.id));
  const title = old ? `Replace ${old.name}` : 'Add exercise';
  const scopes: readonly SegmentOption<ChangeScope>[] = [
    { value: 'today', label: 'Today only' },
    {
      value: 'program',
      label: old ? 'Also in the program' : template ? `Also in ${workoutTitle(template)}` : 'Also in the program',
    },
  ];

  const choose = (lift: Lift) => {
    if (mode.kind === 'replace') store.replaceLift(mode.entry, lift, scope);
    else store.addLiftToWorkout(lift, scope);
    onClose();
  };

  return (
    <>
      <TopBar
        title={title}
        left={
          <button type="button" class="btn text" onClick={onClose}>
            Cancel
          </button>
        }
      />
      <div class="screen-body">
        {template && (
          <>
            <Segmented label="Change applies to" options={scopes} value={scope} onChange={setScope} />
            <Footnote class="scope-note">
              {scope === 'today'
                ? old
                  ? `Just this workout. Next time ${workoutTitle(template)} has ${old.name} again.`
                  : `Just this workout. ${workoutTitle(template)} stays as it is.`
                : old
                  ? `${workoutTitle(template)} uses the new exercise from now on.`
                  : `It's added to ${workoutTitle(template)} for future workouts too.`}
            </Footnote>
          </>
        )}
        <ExerciseChooser
          action={old ? 'Use' : 'Add'}
          groups={[
            { title: 'In your program', lifts: available.filter((l) => inProgram.has(l.id)) },
            { title: 'Other exercises', lifts: available.filter((l) => !inProgram.has(l.id)) },
          ]}
          onChoose={choose}
        />
      </div>
    </>
  );
}
