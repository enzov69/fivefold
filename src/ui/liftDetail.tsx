import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { CUES, SAFETY, WARMUP_LABELS, type Lift, type WarmupStyle } from '../model';
import { clean, estimatedOneRepMax, isSuccess, loadingStep, bestSetReps, wasAttempted } from '../engine';
import {
  Card, LineChart, NumberField, NumberRow, PlateBar, RANGES, Segmented, SectionTitle, StepperRow, TopBar,
  rangeStart, useStore, type Range,
} from './components';

type Tab = 'weight' | 'form' | 'progress' | 'history';
const TABS: { value: Tab; label: string }[] = [
  { value: 'weight', label: 'Weight' },
  { value: 'form', label: 'Form' },
  { value: 'progress', label: 'Progress' },
  { value: 'history', label: 'History' },
];

export function LiftDetailScreen({ liftId, left }: { liftId: string; left: ComponentChildren }) {
  const store = useStore();
  const [tab, setTab] = useState<Tab>('weight');
  const lift = store.lift(liftId);
  if (!lift) {
    return (
      <>
        <TopBar title="Exercise" left={left} />
        <div class="screen-body"><p class="empty">This exercise no longer exists.</p></div>
      </>
    );
  }
  return (
    <>
      <TopBar title={lift.name} left={left} />
      <div class="screen-body">
        <Segmented label="Section" options={TABS} value={tab} onChange={setTab} />
        {tab === 'weight' && <WeightTab lift={lift} />}
        {tab === 'form' && <FormTab lift={lift} />}
        {tab === 'progress' && <ProgressTab lift={lift} />}
        {tab === 'history' && <HistoryTab lift={lift} />}
      </div>
    </>
  );
}

function WeightTab({ lift }: { lift: Lift }) {
  const store = useStore();
  const unit = store.unit;
  const plates = store.data.settings.plates;
  const step = lift.increment > 0 ? lift.increment : loadingStep(plates);
  const set = (change: Partial<Lift>) => store.updateLift({ ...lift, ...change });
  const setWeight = (w: number) => set({ weight: Math.max(lift.barWeight, Math.round(w * 1000) / 1000) });

  return (
    <>
      <Card>
        <div class="center muted small">Next workout</div>
        <div class="big-weight">
          <button class="round-btn" aria-label={`Lower weight by ${clean(step)} ${unit}`} onClick={() => setWeight(lift.weight - step)}
            disabled={lift.weight - step < lift.barWeight}>−</button>
          <NumberField value={lift.weight} label={`${lift.name} weight in ${unit}`} class="field" min={0} max={2000}
            onCommit={(w) => setWeight(w)} />
          <button class="round-btn" aria-label={`Raise weight by ${clean(step)} ${unit}`} onClick={() => setWeight(lift.weight + step)}>+</button>
        </div>
        <div class="center muted small" style={{ marginBottom: '10px' }}>{unit} · {lift.sets} sets of {lift.reps}</div>
        <PlateBar total={lift.weight} bar={lift.barWeight} plates={plates} unit={unit} />
        {(lift.failStreak > 0 || lift.successStreak > 0) && (
          <p class="tiny muted center" style={{ margin: '10px 0 0' }}>
            {lift.failStreak > 0
              ? `Missed ${lift.failStreak} time${lift.failStreak === 1 ? '' : 's'} in a row at this weight.` +
                (lift.deloadAfter > 0 ? ` After ${lift.deloadAfter}, it drops ${clean(lift.deloadPercent)}%.` : '')
              : `${lift.successStreak} of ${lift.incrementEvery} good workouts toward the next increase.`}
          </p>
        )}
      </Card>

      <SectionTitle>Sets and reps</SectionTitle>
      <div class="list">
        <StepperRow label="Sets" value={lift.sets} min={1} max={10} onChange={(v) => set({ sets: v })} />
        <StepperRow label="Reps" value={lift.reps} min={1} max={20} onChange={(v) => set({ reps: v })} />
      </div>

      <SectionTitle>Progression</SectionTitle>
      <div class="list">
        <NumberRow label="Add after a good workout" value={lift.increment} unit={unit} max={100} onCommit={(v) => set({ increment: v })} />
        <StepperRow label="Good workouts needed" value={lift.incrementEvery} min={1} max={10}
          onChange={(v) => set({ incrementEvery: v })} />
        <StepperRow label="Lower weight after misses" value={lift.deloadAfter} min={0} max={10}
          display={lift.deloadAfter === 0 ? 'Never' : `${lift.deloadAfter} in a row`} onChange={(v) => set({ deloadAfter: v })} />
        <StepperRow label="Lower by" value={lift.deloadPercent} min={5} max={50} step={5} display={`${clean(lift.deloadPercent)}%`}
          onChange={(v) => set({ deloadPercent: v })} />
      </div>
      <p class="footnote">
        Finish every rep and the weight goes up next time. Miss reps and you repeat the weight. Miss
        {lift.deloadAfter > 0 ? ` ${lift.deloadAfter} times in a row` : ' repeatedly'} and the weight drops so you can build back
        up with good form.
      </p>

      <SectionTitle>Equipment</SectionTitle>
      <div class="list">
        <NumberRow label="Bar weight" value={lift.barWeight} unit={unit} max={100} onCommit={(v) => set({ barWeight: v })} />
        <label class="row">
          <span class="grow">Warmup</span>
          <select class="field wide" value={lift.warmupStyle} aria-label="Warmup style"
            onChange={(e) => set({ warmupStyle: (e.target as HTMLSelectElement).value as WarmupStyle })}>
            {(Object.keys(WARMUP_LABELS) as WarmupStyle[]).map((k) => <option key={k} value={k}>{WARMUP_LABELS[k]}</option>)}
          </select>
        </label>
      </div>
      <p class="footnote">"Start at floor height" suits deadlifts and rows, where an empty bar sits too low.</p>
    </>
  );
}

function FormTab({ lift }: { lift: Lift }) {
  const store = useStore();
  const cues = lift.cues.length ? lift.cues : (CUES[lift.name] ?? []);
  const safety = SAFETY[lift.name] ?? [];
  const [editing, setEditing] = useState<string | null>(null);
  const save = () => {
    if (editing === null) return;
    const lines = editing.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 20).map((l) => l.slice(0, 300));
    store.updateLift({ ...lift, cues: lines });
    setEditing(null);
  };
  return (
    <>
      <SectionTitle>
        <span class="hstack">
          <span style={{ flex: 1 }}>Key points</span>
          {editing === null
            ? <button class="btn text" style={{ fontSize: '13px', margin: '-12px 0' }} onClick={() => setEditing(cues.join('\n'))}>Edit</button>
            : <button class="btn text" style={{ fontSize: '13px', margin: '-12px 0' }} onClick={save}>Save</button>}
        </span>
      </SectionTitle>
      <Card>
        {editing !== null ? (
          <>
            <textarea class="field" value={editing} aria-label="Key points, one per line" style={{ minHeight: '200px' }}
              onInput={(e) => setEditing((e.target as HTMLTextAreaElement).value)} />
            <p class="tiny muted" style={{ margin: '6px 0 0' }}>One point per line. Clear everything to go back to the built-in points.</p>
          </>
        ) : cues.length ? (
          <ol style={{ margin: 0, paddingLeft: '20px' }}>{cues.map((c, i) => <li key={i} style={{ marginBottom: '8px' }}>{c}</li>)}</ol>
        ) : <span class="muted">No form notes for this exercise.</span>}
      </Card>
      {safety.length > 0 && (
        <>
          <SectionTitle>Lifting safely alone</SectionTitle>
          <Card>
            <ul style={{ margin: 0, paddingLeft: '20px' }}>{safety.map((c, i) => <li key={i} style={{ marginBottom: '8px' }}>{c}</li>)}</ul>
          </Card>
        </>
      )}
      <p class="footnote">Film a set from the side now and then and compare it with these points.</p>
    </>
  );
}

function ProgressTab({ lift }: { lift: Lift }) {
  const store = useStore();
  const [range, setRange] = useState<Range>('All');
  const from = rangeStart(range, store.now());
  const entries = store.entries(lift.id).filter((e) => e.date >= from && wasAttempted(e.entry));
  const points = entries.map((e) => ({ t: e.date, v: e.entry.weight }));
  const best = entries.reduce<{ v: number; date: number } | null>((acc, e) => {
    const v = estimatedOneRepMax(e.entry.weight, bestSetReps(e.entry));
    return !acc || v > acc.v ? { v, date: e.date } : acc;
  }, null);
  const successes = entries.filter((e) => isSuccess(e.entry)).length;
  return (
    <>
      <Segmented label="Time range" options={RANGES} value={range} onChange={setRange} />
      {points.length === 0 ? (
        <p class="empty">No workouts with {lift.name} in this range yet.</p>
      ) : (
        <>
          <Card><LineChart points={points} unit={store.unit} /></Card>
          <div class="list">
            <div class="row"><span class="grow">Workouts</span><span class="value">{entries.length}</span></div>
            <div class="row"><span class="grow">All reps completed</span><span class="value">{successes} of {entries.length}</span></div>
            <div class="row"><span class="grow">Weight change</span>
              <span class="value">{clean(points[points.length - 1]!.v - points[0]!.v)} {store.unit}</span></div>
            {best && (
              <div class="row"><span class="grow">Estimated 1-rep max</span>
                <span class="value">{clean(Math.round(best.v * 10) / 10)} {store.unit}</span></div>
            )}
          </div>
          <p class="footnote">The 1-rep max is an estimate from your best set (Epley formula). It's a guide, not a target to test.</p>
        </>
      )}
    </>
  );
}

function HistoryTab({ lift }: { lift: Lift }) {
  const store = useStore();
  const entries = store.entries(lift.id).slice().reverse();
  if (entries.length === 0) return <p class="empty">No workouts with {lift.name} yet.</p>;
  return (
    <Card>
      <table class="table">
        <thead><tr><th>Date</th><th class="r">Weight</th><th>Reps</th><th class="r">Est. 1RM</th></tr></thead>
        <tbody>
          {entries.map(({ date, entry }) => (
            <tr key={entry.id}>
              <td>{new Date(date).toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(new Date(date).getFullYear() !== new Date(store.now()).getFullYear() ? { year: 'numeric' } : {}) })}</td>
              <td class="r">{clean(entry.weight)}</td>
              <td class={isSuccess(entry) ? 'ok' : 'bad'}>{entry.sets.map((r) => (r === null ? 'x' : r)).join(' ')}</td>
              <td class="r muted">{bestSetReps(entry) > 0 ? clean(Math.round(estimatedOneRepMax(entry.weight, bestSetReps(entry)))) : '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
