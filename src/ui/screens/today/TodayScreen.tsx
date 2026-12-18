import { useState } from 'preact/hooks';
import { useNav, useStore } from '../../../app/context';
import type { Upcoming } from '../../../domain/schedule';
import { estimatedMinutes } from '../../../domain/stats';
import type { Lift, Session } from '../../../domain/types';
import { isSameDay } from '../../../lib/dates';
import { clockTime, longDay } from '../../../lib/format';
import { clean } from '../../../lib/numbers';
import type { BreakInfo } from '../../../state/store';
import { Stepper } from '../../components/controls';
import { Icon } from '../../components/Icon';
import { Load } from '../../components/Load';
import { BannerButton, Card, Footnote, PageTitle, SectionTitle } from '../../components/layout';
import { type Direction, direction, TrendIcon } from '../../components/Trend';
import { AdjustWeightsSheet, MoveDaySheet } from './PlanSheets';

const UPCOMING_COUNT = 4;

export function TodayScreen() {
  const store = useStore();
  const nav = useNav();
  const { data } = store;
  const upcoming = store.upcoming(UPCOMING_COUNT);
  const next = upcoming[0];
  const info = store.breakInfo;

  return (
    <>
      <PageTitle>{data.program.name}</PageTitle>

      {info && <WelcomeBack info={info} />}

      {data.active ? (
        <ActiveCard session={data.active} />
      ) : next ? (
        <NextCard next={next} />
      ) : (
        <Card>
          <span class="muted">Your program has no workouts yet. Add one in the Program tab.</span>
        </Card>
      )}

      {/* One notice at most above the workout; the backup reminder waits below it. */}
      {store.needsExportReminder && !data.active && (
        <BannerButton tone="warn" onClick={() => nav.goTo('settings')}>
          <strong>Back up your log.</strong> It's been a while since your last export. Save a copy to Files in Settings.
        </BannerButton>
      )}

      {data.history.length === 0 && !data.active && (
        <Footnote>
          {/* After setup the weights are already chosen; before it (older installs), explain why they're light. */}
          {data.setupDone
            ? 'Starting weights not quite right? '
            : 'Your first workouts start light on purpose so you can practise form while the bar gets a little heavier every session. Lifted before? '}
          Fivefold can{' '}
          <button type="button" class="inline-link" onClick={() => store.restartSetup()}>
            work out your start
          </button>{' '}
          from a recent set, or set weights yourself in the{' '}
          <button type="button" class="inline-link" onClick={() => nav.goTo('program')}>
            Program
          </button>{' '}
          tab.
        </Footnote>
      )}

      {upcoming.length > 1 && (
        <>
          <SectionTitle>Coming up</SectionTitle>
          {upcoming.slice(1).map((u) => (
            <UpcomingCard key={u.index} item={u} />
          ))}
        </>
      )}
    </>
  );
}

function LiftLine({ lift, trend }: { lift: Lift; trend: Direction }) {
  const store = useStore();
  return (
    <div class="lift-line">
      <span class="name">{lift.name}</span>
      <TrendIcon direction={trend} />
      <Load sets={lift.sets} reps={lift.reps} weight={lift.weight} unit={store.unit} />
    </div>
  );
}

function NextCard({ next }: { next: Upcoming }) {
  const store = useStore();
  const { settings, program } = store.data;
  const [picking, setPicking] = useState(false);
  const [sheet, setSheet] = useState<'weights' | 'day' | null>(null);
  const now = store.now();
  const moved = program.nextDate !== undefined && next.date !== null && next.date.getTime() === program.nextDate;
  const totalSets = next.lifts.reduce((a, l) => a + l.sets, 0);
  const minutes = estimatedMinutes(totalSets, settings.restSuccess, settings.warmupsEnabled);
  const isToday = !next.date || isSameDay(next.date, new Date(now));
  const trend = (l: Lift) => direction(l.weight, store.lastEntry(l.id)?.weight, store.loadingStep);

  return (
    <Card>
      <div class="card-head">
        <div class="grow">
          <h2 class="card-title">Next workout</h2>
          {next.date && (
            <span class="muted small">
              {longDay(next.date)}
              {moved && <span class="moved-tag"> · moved</span>}
            </span>
          )}
        </div>
        <button
          type="button"
          class="btn pill"
          onClick={() => setPicking(!picking)}
          aria-expanded={picking}
          aria-label={`Change workout, now ${next.workout.name}`}
        >
          {next.workout.name} <Icon name="down" size={14} />
        </button>
      </div>
      {picking && (
        <div class="chips">
          {program.workouts.map((w, i) => (
            <button
              type="button"
              key={w.id}
              class="chip"
              aria-pressed={i === next.workoutIndex}
              onClick={() => {
                store.setNextWorkout(i);
                setPicking(false);
              }}
            >
              Workout {w.name}
            </button>
          ))}
        </div>
      )}
      {next.lifts.length === 0 && <p class="muted small">This workout has no exercises. Add some in the Program tab.</p>}
      {next.lifts.map((l, i) => (
        <LiftLine key={`${l.id}-${i}`} lift={l} trend={trend(l)} />
      ))}
      <p class="estimate">
        <Icon name="clock" size={15} /> About {minutes} min{isToday ? ` · done around ${clockTime(now + minutes * 60_000)}` : ''}
      </p>
      {next.lifts.length > 0 && (
        <div class="plan-actions">
          <button type="button" class="plan-action" onClick={() => setSheet('weights')}>
            <Icon name="program" size={17} /> Adjust weights
          </button>
          <button type="button" class="plan-action" onClick={() => setSheet('day')}>
            <Icon name="calendar" size={17} /> Reschedule
          </button>
        </div>
      )}
      <button type="button" class="btn primary block" disabled={next.lifts.length === 0} onClick={() => store.startWorkout()}>
        Start workout {next.workout.name}
      </button>
      {sheet === 'weights' && <AdjustWeightsSheet lifts={next.lifts} onClose={() => setSheet(null)} />}
      {sheet === 'day' && <MoveDaySheet current={next.date} onClose={() => setSheet(null)} />}
    </Card>
  );
}

function ActiveCard({ session }: { session: Session }) {
  const store = useStore();
  const done = session.lifts.reduce((a, l) => a + l.sets.filter((r) => r !== null).length, 0);
  const total = session.lifts.reduce((a, l) => a + l.sets.length, 0);
  return (
    <Card>
      <h2 class="card-title">Workout in progress</h2>
      <p class="muted small card-sub">
        {session.workoutName} · {done} of {total} sets logged
      </p>
      {session.lifts.map((l) => (
        <div key={l.id} class="lift-line">
          <span class="name">{l.name}</span>
          <Load sets={l.sets.length} reps={l.targetReps} weight={l.weight} unit={store.unit} />
        </div>
      ))}
      <button type="button" class="btn primary block spaced-top" onClick={() => store.startWorkout()}>
        Continue workout
      </button>
    </Card>
  );
}

function UpcomingCard({ item }: { item: Upcoming }) {
  const store = useStore();
  const trend = (l: Lift) => direction(l.weight, store.lift(l.id)?.weight, store.loadingStep);
  return (
    <Card>
      <div class="card-head">
        <span class="muted small grow">{item.date ? longDay(item.date) : `Workout ${item.index + 1} from now`}</span>
        <span class="badge">{item.workout.name}</span>
      </div>
      {item.lifts.map((l, i) => (
        <LiftLine key={`${l.id}-${i}`} lift={l} trend={trend(l)} />
      ))}
    </Card>
  );
}

function WelcomeBack({ info }: { info: BreakInfo }) {
  const store = useStore();
  const [percent, setPercent] = useState(info.percent);
  const weeks = Math.floor(info.daysOff / 7);
  const preview = store.previewBreakDeload(percent);
  return (
    <Card>
      <h2 class="card-title">Welcome back</h2>
      <p class="muted small">
        It's been {weeks >= 2 ? `${weeks} weeks` : `${info.daysOff} days`} since your last workout. Starting a little lighter lets
        you rebuild quickly without missing reps.
      </p>
      <div class="row flush">
        <span class="grow">
          Lower all weights by <strong>{percent}%</strong>
        </span>
        <Stepper label="deload percent" value={percent} onChange={setPercent} min={5} max={50} step={5} />
      </div>
      <ul class="break-preview" aria-label="New weights">
        {preview.map((p) => (
          <li key={p.liftId}>
            <span class="grow">{p.name}</span>
            {p.to < p.from ? (
              <span class="break-change">
                <s class="muted">{clean(p.from)}</s> <span aria-hidden="true">→</span>
                <span class="sr-only"> to </span> <strong>{clean(p.to)}</strong> {store.unit}
              </span>
            ) : (
              <span class="muted">
                {clean(p.from)} {store.unit} <span class="small">(no change)</span>
              </span>
            )}
          </li>
        ))}
      </ul>
      <div class="card-actions">
        <button type="button" class="btn text muted" onClick={() => store.dismissBreakPrompt()}>
          Not now
        </button>
        <button type="button" class="btn primary" onClick={() => store.applyBreakDeload(percent)}>
          Lower weights
        </button>
      </div>
    </Card>
  );
}
