import { useState } from 'preact/hooks';
import { clean, wasAttempted } from '../engine';
import {
  BackButton, Card, Icon, LineChart, RANGES, Segmented, SectionTitle, TopBar, rangeStart, useDialog, useNav, useStore,
  type Point, type Range,
} from './components';

const BIG_THREE = ['Squat', 'Bench Press', 'Deadlift'];

export function ProgressScreen() {
  const store = useStore();
  const nav = useNav();
  const dialog = useDialog();
  const [range, setRange] = useState<Range>('3M');
  const from = rangeStart(range, store.now());
  const unit = store.unit;
  const { lifts, bodyWeights, history } = store.data;

  const series = lifts
    .map((l) => ({ lift: l, points: store.entries(l.id).filter((e) => e.date >= from).map((e) => ({ t: e.date, v: e.entry.weight })) }))
    .filter((s) => s.points.length > 0);

  const bigThree = lifts.filter((l) => BIG_THREE.includes(l.name));
  const total = bigThree.reduce((a, l) => a + l.weight, 0);

  const bw: Point[] = bodyWeights.filter((b) => b.date >= from).map((b) => ({ t: b.date, v: b.weight }));
  const lastBw = bodyWeights[bodyWeights.length - 1];
  const workoutsInRange = history.filter((s) => s.startedAt >= from && s.lifts.some(wasAttempted)).length;

  const logWeight = async () => {
    const v = await dialog.askNumber({
      title: 'Log body weight', confirm: 'Save',
      numberInput: { label: unit, initial: lastBw ? clean(lastBw.weight) : '' },
    });
    if (v !== null) store.logBodyWeight(v);
  };

  return (
    <>
      <h1 class="large-title">Progress</h1>
      <Segmented label="Time range" options={RANGES} value={range} onChange={setRange} />

      <div class="list">
        {bigThree.length === 3 && (
          <div class="row"><span class="grow">Squat + bench + deadlift (next workouts)</span><span class="value">{clean(total)} {unit}</span></div>
        )}
        <div class="row"><span class="grow">Workouts in this range</span><span class="value">{workoutsInRange}</span></div>
      </div>

      {series.length === 0 && (
        <div class="empty"><Icon name="chart" size={44} /><p>Charts appear after your first workout.</p></div>
      )}
      {series.map(({ lift, points }) => (
        <div key={lift.id}>
          <SectionTitle>
            <button class="btn text" style={{ padding: 0, minHeight: 0, fontSize: 'inherit' }} onClick={() => nav.push({ kind: 'lift', id: lift.id })}>
              {lift.name} ›
            </button>
          </SectionTitle>
          <Card>
            <div class="hstack small" style={{ marginBottom: '4px' }}>
              <span class="muted grow" style={{ flex: 1 }}>Work weight</span>
              <strong class="num">{clean(points[points.length - 1]!.v)} {unit}</strong>
            </div>
            <LineChart points={points} unit={unit} height={150} />
          </Card>
        </div>
      ))}

      <SectionTitle>Body weight</SectionTitle>
      <Card>
        {bw.length > 0 ? <LineChart points={bw} unit={unit} height={150} /> : <p class="muted small" style={{ margin: 0 }}>No entries in this range.</p>}
        <div class="hstack" style={{ marginTop: '10px' }}>
          <button class="btn pill primary" onClick={logWeight}><Icon name="plus" size={16} /> Log weight</button>
          <span class="spacer" />
          {bodyWeights.length > 0 && <button class="btn text" onClick={() => nav.push({ kind: 'bodyWeights' })}>All entries ›</button>}
        </div>
      </Card>
    </>
  );
}

export function BodyWeightsScreen() {
  const store = useStore();
  const dialog = useDialog();
  const entries = store.data.bodyWeights.slice().reverse();
  return (
    <>
      <TopBar title="Body weight" left={<BackButton />} />
      <div class="screen-body">
        {entries.length === 0 ? <p class="empty">No entries yet.</p> : (
          <div class="list">
            {entries.map((b) => (
              <div class="row" key={b.id}>
                <span class="grow">{new Date(b.date).toLocaleDateString(undefined, { dateStyle: 'medium' })}</span>
                <span class="value">{clean(b.weight)} {store.unit}</span>
                <button class="icon-btn" style={{ color: 'var(--danger)' }} aria-label="Delete entry" onClick={async () => {
                  const ok = await dialog.confirm({ title: 'Delete this entry?', confirm: 'Delete', destructive: true });
                  if (ok) store.deleteBodyWeight(b.id);
                }}><Icon name="close" size={18} /></button>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
