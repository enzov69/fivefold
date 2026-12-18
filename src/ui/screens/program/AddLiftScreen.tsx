import { useNav, useStore } from '../../../app/context';
import { workoutTitle } from '../../../domain/defaults';
import { Empty, SubScreen } from '../../components/layout';
import { ExerciseChooser } from './ExerciseChooser';

export function AddLiftScreen({ workoutIndex }: { workoutIndex: number }) {
  const store = useStore();
  const nav = useNav();
  const workout = store.data.program.workouts[workoutIndex];

  if (!workout) {
    return (
      <SubScreen title="Add exercise">
        <Empty>This workout no longer exists.</Empty>
      </SubScreen>
    );
  }
  const existing = store.data.lifts.filter((l) => !workout.liftIds.includes(l.id));

  return (
    <SubScreen title={`Add to ${workoutTitle(workout)}`}>
      <ExerciseChooser
        groups={[
          {
            title: 'Your exercises',
            lifts: existing,
            footnote: 'An exercise in more than one workout keeps one weight across them.',
          },
        ]}
        onChoose={(lift) => {
          store.addLift(lift, workoutIndex);
          nav.pop();
        }}
      />
    </SubScreen>
  );
}
