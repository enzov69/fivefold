import { useState } from 'preact/hooks';
import { useStore } from '../../../app/context';
import { CATALOG, isBodyweightExercise } from '../../../content/coaching';
import { makeLift } from '../../../domain/defaults';
import { LIMITS } from '../../../domain/limits';
import type { Lift } from '../../../domain/types';
import { UNITS } from '../../../domain/units';
import { formatWeight } from '../../../lib/format';
import { NumberRow } from '../../components/controls';
import { Icon } from '../../components/Icon';
import { Card, Footnote, SectionTitle } from '../../components/layout';

export interface ExerciseGroup {
  title: string;
  lifts: readonly Lift[];
  footnote?: string;
}

/**
 * Pick an exercise: one already saved (in the groups given), or a new one named from the
 * catalog or typed in. Shared by "Add exercise" in the program and the workout's
 * replace/add actions. `action` is the verb on each row ("Add", "Use").
 */
export function ExerciseChooser({
  groups,
  action = 'Add',
  onChoose,
}: {
  groups: readonly ExerciseGroup[];
  action?: string;
  onChoose: (lift: Lift) => void;
}) {
  const store = useStore();
  const unit = store.unit;
  const info = UNITS[unit];
  const [name, setName] = useState('');
  const [weight, setWeight] = useState(info.defaultBar);
  const [increment, setIncrement] = useState(info.smallIncrement);
  const [bar, setBar] = useState(info.defaultBar);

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
    onChoose(makeLift({ name: n, weight: Math.max(bar, weight), increment, barWeight: bar }));
  };

  return (
    <>
      {groups
        .filter((g) => g.lifts.length > 0)
        .map((g) => (
          <div key={g.title}>
            <SectionTitle>{g.title}</SectionTitle>
            <div class="list">
              {g.lifts.map((l) => (
                <button type="button" class="row" key={l.id} onClick={() => onChoose(l)}>
                  <span class="grow">
                    {l.name}
                    <span class="row-sub">{l.weight > 0 ? formatWeight(l.weight, unit) : 'Bodyweight'}</span>
                  </span>
                  <span class="row-add">
                    {action === 'Add' && <Icon name="plus" size={16} />} {action}
                  </span>
                </button>
              ))}
            </div>
            {g.footnote && <Footnote>{g.footnote}</Footnote>}
          </div>
        ))}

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
          {action} {name.trim() || 'exercise'}
        </button>
      </Card>
    </>
  );
}
