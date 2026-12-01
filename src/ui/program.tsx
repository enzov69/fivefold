import { useEffect, useState } from 'preact/hooks';
import { CATALOG, UNITS, makeLift, workoutTitle } from '../model';
import { clean } from '../engine';
import { MAX_WORKOUTS } from '../store';
import { BackButton, Card, Icon, NumberRow, SectionTitle, TopBar, WEEKDAYS, useDialog, useNav, useStore } from './components';

export function ProgramScreen() {
  const store = useStore();
  const nav = useNav();
  const dialog = useDialog();
  const { program } = store.data;
  const [name, setName] = useState(program.name);
  useEffect(() => setName(program.name), [program.name]);

  const removeWorkout = async (i: number) => {
    const w = program.workouts[i]!;
    const ok = await dialog.confirm({
      title: `Delete ${workoutTitle(w)}?`,
      message: 'Past workouts stay in your history. Exercises stay available to add back.',
      confirm: 'Delete', destructive: true,
    });
    if (ok) store.deleteWorkout(i);
  };

  const reset = async () => {
    if (store.data.active) {
      await dialog.alert('Finish your workout first', 'The program can be reset once the workout in progress is finished or discarded.');
      return;
    }
    const ok = await dialog.confirm({
      title: 'Reset program?',
      message: 'Exercises, weights and workouts go back to the starting setup. Your history and body weight log are kept.',
      confirm: 'Reset program', destructive: true,
    });
    if (ok) store.resetProgram();
  };

  return (
    <>
      <h1 class="large-title">Program</h1>
      <div class="list">
        <label class="row">
          <span class="grow">Name</span>
          <input class="field wide" value={name} maxLength={80} aria-label="Program name"
            onInput={(e) => setName((e.target as HTMLInputElement).value)}
            onBlur={() => store.setProgramName(name.trim() || program.name)} />
        </label>
      </div>

      <SectionTitle>Training days</SectionTitle>
      <div class="hstack wrap" role="group" aria-label="Training days">
        {WEEKDAYS.map((d, i) => (
          <button key={d} class="chip" aria-pressed={program.trainingDays.includes(i)} onClick={() => store.toggleTrainingDay(i)}>{d}</button>
        ))}
      </div>
      <p class="footnote">
        Three days a week with a rest day between suits most people. Days only set the dates shown on Today; the
        workouts simply alternate in order, so a missed day never breaks anything.
      </p>

      {program.workouts.map((w, wi) => (
        <div key={w.id}>
          <SectionTitle>
            <span class="hstack">
              <span class="grow" style={{ flex: 1 }}>{workoutTitle(w)}{program.nextIndex === wi ? ' · next' : ''}</span>
              {program.workouts.length > 1 && (
                <button class="btn text" style={{ minHeight: '44px', padding: '0 4px', margin: '-12px 0', color: 'var(--danger)', fontSize: '13px' }}
                  onClick={() => removeWorkout(wi)}>Delete</button>
              )}
            </span>
          </SectionTitle>
          <div class="list">
            {w.liftIds.map((id, pi) => {
              const lift = store.lift(id);
              if (!lift) return null;
              return (
                <div class="row" key={`${id}-${pi}`}>
                  <button class="grow" style={{ textAlign: 'left', flex: 1 }} onClick={() => nav.push({ kind: 'lift', id })}>
                    <div>{lift.name}</div>
                    <div class="tiny muted">{lift.sets}×{lift.reps} · {clean(lift.weight)} {store.unit}</div>
                  </button>
                  <button class="icon-btn" aria-label={`Move ${lift.name} up`} disabled={pi === 0}
                    onClick={() => store.moveLift(wi, pi, -1)}><Icon name="up" size={18} /></button>
                  <button class="icon-btn" aria-label={`Move ${lift.name} down`} disabled={pi === w.liftIds.length - 1}
                    onClick={() => store.moveLift(wi, pi, 1)}><Icon name="down" size={18} /></button>
                  <button class="icon-btn" aria-label={`Remove ${lift.name} from ${workoutTitle(w)}`} style={{ color: 'var(--danger)' }}
                    onClick={async () => {
                      const ok = await dialog.confirm({
                        title: `Remove ${lift.name}?`,
                        message: `It comes out of ${workoutTitle(w)}. Its weight and history are kept.`,
                        confirm: 'Remove', destructive: true,
                      });
                      if (ok) store.removeLift(wi, pi);
                    }}><Icon name="close" size={18} /></button>
                </div>
              );
            })}
            <button class="row accent" onClick={() => nav.push({ kind: 'addLift', workoutIndex: wi })}>
              <Icon name="plus" size={18} /> <span class="grow">Add exercise</span>
            </button>
          </div>
        </div>
      ))}

      <div class="list" style={{ marginTop: '20px' }}>
        <button class="row accent" disabled={program.workouts.length >= MAX_WORKOUTS} onClick={() => store.addWorkout()}><Icon name="plus" size={18} /> <span class="grow">Add workout</span></button>
        <button class="row danger" onClick={reset}><span class="grow">Reset program</span></button>
      </div>
      {store.data.active && (
        <p class="footnote">Changes to weights also update the workout in progress. Added or removed exercises apply from the next workout.</p>
      )}
    </>
  );
}

const BODYWEIGHT = ['chin-up', 'chin-ups', 'pull-up', 'pull-ups', 'dip', 'dips', 'push-up', 'push-ups'];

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
  const existing = store.data.lifts.filter((l) => !workout?.liftIds.includes(l.id));

  if (!workout) {
    return <><TopBar title="Add exercise" left={<BackButton />} /><div class="screen-body"><p class="empty">Workout not found.</p></div></>;
  }

  const pickName = (v: string) => {
    setName(v);
    if (BODYWEIGHT.includes(v.trim().toLowerCase())) { setBar(0); setWeight(0); }
  };
  const create = () => {
    const n = name.trim().slice(0, 80);
    if (!n) return;
    store.addLift(makeLift({ name: n, weight: Math.max(bar, weight), increment, barWeight: bar }), workoutIndex);
    nav.pop();
  };

  return (
    <>
      <TopBar title={`Add to ${workoutTitle(workout)}`} left={<BackButton />} />
      <div class="screen-body">
        {existing.length > 0 && (
          <>
            <SectionTitle>Your exercises</SectionTitle>
            <div class="list">
              {existing.map((l) => (
                <button class="row link" key={l.id} onClick={() => { store.addLift(l, workoutIndex); nav.pop(); }}>
                  <span class="grow">{l.name}</span><span class="value small">{clean(l.weight)} {unit}</span>
                </button>
              ))}
            </div>
            <p class="footnote">Shared exercises keep one weight across workouts.</p>
          </>
        )}

        <SectionTitle>New exercise</SectionTitle>
        <div class="list">
          <label class="row">
            <span class="grow">Name</span>
            <input class="field wide" list="catalog" value={name} maxLength={80} placeholder="e.g. Chin-up" aria-label="Exercise name"
              onInput={(e) => pickName((e.target as HTMLInputElement).value)} />
          </label>
          <NumberRow label="Starting weight" value={weight} unit={unit} max={2000} onCommit={setWeight} />
          <NumberRow label="Add after a good workout" value={increment} unit={unit} max={100} onCommit={setIncrement} />
          <NumberRow label="Bar weight" value={bar} unit={unit} max={100} onCommit={setBar} />
        </div>
        <datalist id="catalog">{CATALOG.map((c) => <option key={c} value={c} />)}</datalist>
        <p class="footnote">For bodyweight moves like chin-ups, set the bar weight to 0 and use weight for any load you add.</p>
        <Card>
          <button class="btn primary block" disabled={!name.trim()} onClick={create}>Add {name.trim() || 'exercise'}</button>
        </Card>
      </div>
    </>
  );
}
