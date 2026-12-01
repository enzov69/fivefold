import { useState } from 'preact/hooks';
import { useNav, useStore } from '../../../app/context';
import { BIG_THREE } from '../../../content/coaching';
import { LIMITS } from '../../../domain/limits';
import { wasAttempted } from '../../../domain/progression';
import { DEFAULT_RANGE, type Range, rangeStart } from '../../../lib/dates';
import { formatWeight } from '../../../lib/format';
import { clean } from '../../../lib/numbers';
import { useDialog } from '../../components/Dialog';
import { Icon } from '../../components/Icon';
import { LineChart, type Point } from '../../components/LineChart';
import { Card, Empty, InfoRow, PageTitle, SectionTitle } from '../../components/layout';
import { RangePicker } from '../../components/RangePicker';

const CHART_HEIGHT = 160;

export function ProgressScreen() {
  const store = useStore();
  const nav = useNav();
  const dialog = useDialog();
  const [range, setRange] = useState<Range>(DEFAULT_RANGE);
  const from = rangeStart(range, store.now());
  const unit = store.unit;
  const { lifts, bodyWeights, history } = store.data;

  const series = lifts
    .map((lift) => ({
      lift,
      points: store
        .entries(lift.id)
        .filter((e) => e.date >= from)
        .map((e) => ({ t: e.date, v: e.entry.weight })),
    }))
    .filter((s) => s.points.length > 0);

  const bigThree = lifts.filter((l) => BIG_THREE.includes(l.name));
  const total = bigThree.reduce((a, l) => a + l.weight, 0);
  const bw: Point[] = bodyWeights.filter((b) => b.date >= from).map((b) => ({ t: b.date, v: b.weight }));
  const lastBw = bodyWeights.at(-1);
  const workoutsInRange = history.filter((s) => s.startedAt >= from && s.lifts.some(wasAttempted)).length;

  const logWeight = async () => {
    const v = await dialog.askNumber({
      title: 'Log body weight',
      label: `Body weight (${unit})`,
      confirm: 'Save',
      initial: lastBw ? clean(lastBw.weight) : '',
      check: (n) =>
        n < LIMITS.bodyWeight.min || n > LIMITS.bodyWeight.max
          ? `Enter a weight between ${LIMITS.bodyWeight.min} and ${LIMITS.bodyWeight.max} ${unit}.`
          : null,
    });
    if (v !== null) store.logBodyWeight(v);
  };

  return (
    <>
      <PageTitle>Progress</PageTitle>
      <RangePicker value={range} onChange={setRange} />

      <div class="list">
        {bigThree.length === BIG_THREE.length && (
          <InfoRow label="Current squat, bench and deadlift total" value={formatWeight(total, unit)} />
        )}
        <InfoRow label="Workouts in this range" value={workoutsInRange} />
      </div>

      {series.length === 0 && <Empty icon="chart">Charts appear after your first workout.</Empty>}
      {series.map(({ lift, points }) => (
        <section key={lift.id}>
          <h2 class="section-title">
            <button type="button" class="section-link" onClick={() => nav.push({ kind: 'lift', id: lift.id })}>
              {lift.name} <span aria-hidden="true">›</span>
            </button>
          </h2>
          <Card>
            <div class="chart-head small">
              <span class="muted grow">Work weight</span>
              <strong class="num">{formatWeight(points.at(-1)?.v ?? 0, unit)}</strong>
            </div>
            <LineChart points={points} unit={unit} height={CHART_HEIGHT} title={`${lift.name} work weight`} />
          </Card>
        </section>
      ))}

      <SectionTitle>Body weight</SectionTitle>
      <Card>
        {bw.length > 0 ? (
          <LineChart points={bw} unit={unit} height={CHART_HEIGHT} title="Body weight" />
        ) : (
          <p class="muted small">No entries in this range.</p>
        )}
        <div class="card-actions">
          <button type="button" class="btn pill primary" onClick={logWeight}>
            <Icon name="plus" size={16} /> Log weight
          </button>
          {bodyWeights.length > 0 && (
            <button type="button" class="btn text" onClick={() => nav.push({ kind: 'bodyWeights' })}>
              All entries ›
            </button>
          )}
        </div>
      </Card>
    </>
  );
}
