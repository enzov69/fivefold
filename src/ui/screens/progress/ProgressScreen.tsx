import { useState } from 'preact/hooks';
import { useNav, useStore } from '../../../app/context';
import { BIG_THREE } from '../../../content/coaching';
import { LIMITS } from '../../../domain/limits';
import { wasAttempted } from '../../../domain/progression';
import { type Metric, metricSeries, movingAverage } from '../../../domain/stats';
import { DEFAULT_RANGE, type Range, rangeStart } from '../../../lib/dates';
import { mediumDate } from '../../../lib/format';
import { clean } from '../../../lib/numbers';
import { useDialog } from '../../components/Dialog';
import { Icon } from '../../components/Icon';
import { LineChart, type Point } from '../../components/LineChart';
import { Card, Empty, PageTitle, SectionTitle, Stat, Stats, StatWeight } from '../../components/layout';
import { METRIC_TITLE, MetricChips } from '../../components/MetricChips';
import { metricNumber, metricUnit } from '../../components/metricFormat';
import { RangePicker } from '../../components/RangePicker';

const CHART_HEIGHT = 160;
const AVERAGE_DAYS = 7;

export function ProgressScreen() {
  const store = useStore();
  const nav = useNav();
  const dialog = useDialog();
  const [range, setRange] = useState<Range>(DEFAULT_RANGE);
  const [metric, setMetric] = useState<Metric>('weight');
  const from = rangeStart(range, store.now());
  const unit = store.unit;
  const { lifts, bodyWeights, history } = store.data;

  const series = lifts
    .map((lift) => ({
      lift,
      points: metricSeries(
        store.entries(lift.id).filter((e) => e.date >= from),
        metric,
      ),
    }))
    .filter((s) => s.points.length > 0);

  const bigThree = lifts.filter((l) => BIG_THREE.includes(l.name));
  const total = bigThree.reduce((a, l) => a + l.weight, 0);
  // The average runs over every entry, so the first days of a range still average a full week.
  const bwAll: Point[] = bodyWeights.map((b) => ({ t: b.date, v: b.weight }));
  const bwAverage = movingAverage(bwAll, AVERAGE_DAYS);
  const bw = bwAll.filter((p) => p.t >= from);
  const bwAverageInRange = bwAverage.filter((p) => p.t >= from);
  const lastBw = bodyWeights.at(-1);
  const lastAverage = bwAverage.at(-1);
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

  const hasWorkouts = history.some((s) => s.lifts.some(wasAttempted));

  return (
    <>
      <PageTitle>Progress</PageTitle>
      {hasWorkouts ? (
        <>
          <RangePicker value={range} onChange={setRange} />
          <Stats>
            {bigThree.length === BIG_THREE.length && (
              <Stat label="Squat + bench + deadlift" value={<StatWeight value={total} unit={unit} />} />
            )}
            <Stat label="Workouts in range" value={workoutsInRange} />
          </Stats>
          {series.length > 0 && <MetricChips value={metric} onChange={setMetric} />}
          {series.length === 0 && <Empty icon="chart">No workouts in this range. Try a longer one.</Empty>}
        </>
      ) : (
        <Empty icon="chart" title="No progress yet">
          A chart for each lift appears here after your first workout.
        </Empty>
      )}
      {series.map(({ lift, points }) => (
        <section key={lift.id}>
          <h2 class="section-title">
            <button type="button" class="section-link" onClick={() => nav.push({ kind: 'lift', id: lift.id })}>
              {lift.name} <span aria-hidden="true">›</span>
            </button>
          </h2>
          <Card>
            <div class="chart-head small">
              <span class="muted grow">{METRIC_TITLE[metric]}</span>
              <strong class="num">
                {metricNumber(points.at(-1)?.v ?? 0, metric)} {metricUnit(metric, unit)}
              </strong>
            </div>
            <LineChart
              points={points}
              unit={metricUnit(metric, unit)}
              wholeNumbers={metric === 'reps'}
              height={CHART_HEIGHT}
              title={`${lift.name} ${METRIC_TITLE[metric].toLowerCase()}`}
            />
          </Card>
        </section>
      ))}

      <SectionTitle>Body weight</SectionTitle>
      <Card>
        {bw.length > 1 && lastBw ? (
          <>
            <LineChart
              points={bw}
              secondary={bwAverageInRange}
              secondaryLabel={`${AVERAGE_DAYS}-day average`}
              unit={unit}
              height={CHART_HEIGHT}
              title="Body weight"
            />
            <div class="chart-legend tiny muted" aria-hidden="true">
              <span>
                <span class="legend-line" /> Entries
              </span>
              <span>
                <span class="legend-line secondary" /> {AVERAGE_DAYS}-day average
              </span>
            </div>
            <div class="bw-stats">
              <div>
                <span class="muted small">Latest</span>
                <strong>
                  <StatWeight value={lastBw.weight} unit={unit} />
                </strong>
              </div>
              {lastAverage && (
                <div>
                  <span class="muted small">{AVERAGE_DAYS}-day average</span>
                  <strong>
                    <StatWeight value={lastAverage.v} unit={unit} />
                  </strong>
                </div>
              )}
            </div>
          </>
        ) : lastBw ? (
          <div class="single-stat">
            <span class="stat-value">
              <StatWeight value={lastBw.weight} unit={unit} />
            </span>
            <span class="muted small">
              {bodyWeights.length > 1
                ? `Latest, on ${mediumDate(lastBw.date)}`
                : `${mediumDate(lastBw.date)}. Log another to see a chart.`}
            </span>
          </div>
        ) : (
          <p class="muted small">Log your body weight now and then to see how it changes alongside your lifts.</p>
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
