import { useState } from 'preact/hooks';
import { useNav, useStore } from '../../../app/context';
import { CATALOG, isBodyweightExercise } from '../../../content/coaching';
import { makeLift, workoutTitle } from '../../../domain/defaults';
import { LIMITS } from '../../../domain/limits';
import { UNITS } from '../../../domain/units';
import { formatWeight } from '../../../lib/format';
import { NumberRow } from '../../components/controls';
import { Icon } from '../../components/Icon';
import { Card, Empty, Footnote, SectionTitle, SubScreen } from '../../components/layout';

export function AddLiftScreen({ workoutIndex }: { workoutIndex: number }) {
  const store = useStore();
  const nav = useNav();
  const unit = store.unit;
  const info = UNITS[unit];
  const workout = store.data.program.workouts[workoutIndex];
  const [name, setName] = useState('');
  const [weight, setWeight] = useState(info.defaultBar);
  const [increment, setIncrement] = useState(info.smallIncrement);
  const [bar, setBar] = useState(info.defaultBar);

  if (!workout) {
    return (
      <SubScreen title="Add exercise">
        <Empty>This workout no longer exists.</Empty>
      </SubScreen>
    );
  }
  const existing = store.data.lifts.filter((l) => !workout.liftIds.includes(l.id));

  const pickName = (v: string) => {
    setName(v);
    if (isBodyweightExercise(v)) {
      setBar(0);
      setWeight(0);
    }
  };
  const create = () => {
    const n = name.trim().slice(0, LIMITS.nameLength);
    if (!n) return;
    store.addLift(makeLift({ name: n, weight: Math.max(bar, weight), increment, barWeight: bar }), workoutIndex);
    nav.pop();
  };

  return (
    <SubScreen title={`Add to ${workoutTitle(workout)}`}>
      {existing.length > 0 && (
        <>
          <SectionTitle>Your exercises</SectionTitle>
          <div class="list">
            {existing.map((l) => (
              <button
                type="button"
                class="row"
                key={l.id}
                onClick={() => {
                  store.addLift(l, workoutIndex);
                  nav.pop();
                }}
              >
                <span class="grow">
                  {l.name}
                  <span class="row-sub">{l.weight > 0 ? formatWeight(l.weight, unit) : 'Bodyweight'}</span>
                </span>
                <span class="row-add">
                  <Icon name="plus" size={16} /> Add
                </span>
              </button>
            ))}
          </div>
          <Footnote>An exercise in more than one workout keeps one weight across them.</Footnote>
        </>
      )}

      <SectionTitle>New exercise</SectionTitle>
      <div class="list">
        <label class="row">
          <span class="grow">Name</span>
          <input
            class="field wide"
            list="exercise-catalog"
            value={name}
            maxLength={LIMITS.nameLength}
            placeholder="e.g. Chin-up"
            onInput={(e) => pickName(e.currentTarget.value)}
          />
        </label>
        <NumberRow label="Starting weight" value={weight} unit={unit} max={LIMITS.weight.max} onCommit={setWeight} />
        <NumberRow
          label="Add after a good workout"
          value={increment}
          unit={unit}
          max={LIMITS.weight.max}
          onCommit={setIncrement}
        />
        <NumberRow label="Bar weight" value={bar} unit={unit} max={LIMITS.weight.max} onCommit={setBar} />
      </div>
      <datalist id="exercise-catalog">
        {CATALOG.map((c) => (
          <option key={c} value={c} />
        ))}
      </datalist>
      <Footnote>For bodyweight moves like chin-ups, set the bar weight to 0 and use weight for any load you add.</Footnote>
      <Card>
        <button type="button" class="btn primary block" disabled={!name.trim()} onClick={create}>
          Add {name.trim() || 'exercise'}
        </button>
      </Card>
    </SubScreen>
  );
}
