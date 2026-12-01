import { useState } from 'preact/hooks';
import type { Lift } from '../model';
import { clean, estimatedMinutes, type Upcoming } from '../engine';
import type { BreakInfo } from '../store';
import { Card, Icon, Stepper, useStore } from './components';

const dateFmt = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });

export function TodayScreen({ onGoTo }: { onGoTo: (tab: 'program' | 'settings') => void }) {
  const store = useStore();
  const { data } = store;
  const upcoming = store.upcoming(4);
  const next = upcoming[0];
  const info = store.breakInfo;

  return (
    <>
      <h1 class="large-title">{data.program.name}</h1>

      {info && <WelcomeBack info={info} />}

      {store.needsExportReminder && !data.active && (
        <button class="banner warn" style={{ width: '100%', textAlign: 'left' }} onClick={() => onGoTo('settings')}>
          <span class="grow">
            <strong>Back up your log.</strong> It's been a while since your last export. Save a copy to Files in Settings.
          </span>
          <span aria-hidden="true">›</span>
        </button>
      )}

      {data.active ? <ActiveCard /> : next ? <NextCard next={next} /> : (
        <Card><span class="muted">Your program has no workouts yet. Add one in the Program tab.</span></Card>
      )}

      {data.history.length === 0 && !data.active && (
        <p class="footnote">
          Your first workouts start light on purpose so you can practise form while the bar gets a little heavier every
          session. If you've lifted before, set your own starting weights in the{' '}
          <button class="btn text" style={{ padding: 0, minHeight: 0 }} onClick={() => onGoTo('program')}>Program</button> tab.
        </p>
      )}

      {upcoming.length > 1 && (
        <>
          <div class="section-title">Coming up</div>
          {upcoming.slice(1).map((u) => <UpcomingCard key={u.index} item={u} />)}
        </>
      )}
    </>
  );
}

function LiftLine({ lift, up }: { lift: Lift; up: boolean }) {
  const store = useStore();
  return (
    <div class="lift-line">
      <span class="name">{lift.name}</span>
      {up && <span class="up" aria-label="weight goes up"><Icon name="up" size={16} /></span>}
      <span class="num">{lift.sets}×{lift.reps}&nbsp; {clean(lift.weight)} {store.unit}</span>
    </div>
  );
}

function NextCard({ next }: { next: Upcoming }) {
  const store = useStore();
  const { settings, program } = store.data;
  const [picking, setPicking] = useState(false);
  const totalSets = next.lifts.reduce((a, l) => a + l.sets, 0);
  const minutes = estimatedMinutes(totalSets, settings.restSuccess, settings.warmupsEnabled);
  const finish = new Date(store.now() + minutes * 60000).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
  const isUp = (l: Lift) => {
    const last = store.lastEntry(l.id);
    return !!last && l.weight > last.weight;
  };
  return (
    <Card>
      <div class="hstack" style={{ marginBottom: '6px' }}>
        <div class="grow vstack" style={{ gap: '2px', flex: 1 }}>
          <strong style={{ fontSize: '22px' }}>Next workout</strong>
          {next.date && <span class="muted small">{dateFmt(next.date)}</span>}
        </div>
        <button class="btn pill" onClick={() => setPicking(!picking)} aria-expanded={picking}
          aria-label={`Change workout, now ${next.workout.name}`}>
          {next.workout.name} <Icon name="down" size={14} />
        </button>
      </div>
      {picking && (
        <div class="hstack wrap" style={{ margin: '6px 0 8px' }}>
          {program.workouts.map((w, i) => (
            <button key={w.id} class="chip" aria-pressed={i === next.workoutIndex}
              onClick={() => { store.setNextWorkout(i); setPicking(false); }}>
              Workout {w.name}
            </button>
          ))}
        </div>
      )}
      {next.lifts.length === 0 && <p class="muted small">This workout has no exercises. Add some in the Program tab.</p>}
      {next.lifts.map((l, i) => <LiftLine key={`${l.id}-${i}`} lift={l} up={isUp(l)} />)}
      <div class="center muted small hstack" style={{ justifyContent: 'center', margin: '12px 0' }}>
        <Icon name="clock" size={15} /> About {minutes} min{!next.date || next.date.toDateString() === new Date(store.now()).toDateString() ? ` · done around ${finish}` : ''}
      </div>
      <button class="btn primary block" disabled={next.lifts.length === 0} onClick={() => store.startWorkout()}>
        Start Workout {next.workout.name}
      </button>
    </Card>
  );
}

function ActiveCard() {
  const store = useStore();
  const s = store.data.active!;
  const done = s.lifts.reduce((a, l) => a + l.sets.filter((r) => r !== null).length, 0);
  const total = s.lifts.reduce((a, l) => a + l.sets.length, 0);
  return (
    <Card>
      <strong style={{ fontSize: '22px' }}>Workout in progress</strong>
      <div class="muted small" style={{ margin: '2px 0 8px' }}>{s.workoutName} · {done} of {total} sets logged</div>
      {s.lifts.map((l) => (
        <div key={l.id} class="lift-line">
          <span class="name">{l.name}</span>
          <span class="num muted">{l.sets.length}×{l.targetReps} {clean(l.weight)} {store.unit}</span>
        </div>
      ))}
      <button class="btn primary block" style={{ marginTop: '12px' }} onClick={() => store.startWorkout()}>
        Continue workout
      </button>
    </Card>
  );
}

function UpcomingCard({ item }: { item: Upcoming }) {
  const store = useStore();
  const isUp = (l: Lift) => {
    const current = store.lift(l.id);
    return !!current && l.weight > current.weight;
  };
  return (
    <Card>
      <div class="hstack" style={{ marginBottom: '2px' }}>
        <span class="muted small grow" style={{ flex: 1 }}>{item.date ? dateFmt(item.date) : `Workout ${item.index + 1} from now`}</span>
        <span class="chip" style={{ minHeight: '26px', padding: '3px 10px', fontSize: '13px', fontWeight: 700 }}>{item.workout.name}</span>
      </div>
      {item.lifts.map((l, i) => <LiftLine key={`${l.id}-${i}`} lift={l} up={isUp(l)} />)}
    </Card>
  );
}

function WelcomeBack({ info }: { info: BreakInfo }) {
  const store = useStore();
  const [percent, setPercent] = useState(info.percent);
  return (
    <Card>
      <strong style={{ fontSize: '19px' }}>Welcome back</strong>
      <p class="muted small" style={{ margin: '6px 0 10px' }}>
        It's been {info.daysOff} days since your last workout. Starting a little lighter lets you rebuild quickly
        without missing reps.
      </p>
      <div class="row" style={{ padding: '6px 0', borderBottom: 0 }}>
        <span class="grow">Lower all weights by <strong>{percent}%</strong></span>
        <Stepper label="deload percent" value={percent} onChange={setPercent} min={5} max={50} step={5} />
      </div>
      <div class="hstack" style={{ marginTop: '8px' }}>
        <button class="btn text muted" onClick={() => store.dismissBreakPrompt()}>Not now</button>
        <span class="spacer" />
        <button class="btn primary" onClick={() => store.applyBreakDeload(percent)}>Lower weights</button>
      </div>
    </Card>
  );
}
