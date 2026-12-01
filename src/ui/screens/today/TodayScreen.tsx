import { useState } from 'preact/hooks';
import { useNav, useStore } from '../../../app/context';
import type { Upcoming } from '../../../domain/schedule';
import { estimatedMinutes } from '../../../domain/stats';
import type { Lift, Session } from '../../../domain/types';
import { isSameDay } from '../../../lib/dates';
import { clockTime, formatWeight, longDay } from '../../../lib/format';
import type { BreakInfo } from '../../../state/store';
import { Stepper } from '../../components/controls';
import { Icon } from '../../components/Icon';
import { BannerButton, Card, Footnote, PageTitle, SectionTitle } from '../../components/layout';
import { type Direction, direction, TrendIcon } from '../../components/Trend';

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

      {store.needsExportReminder && !data.active && (
        <BannerButton tone="warn" onClick={() => nav.goTo('settings')}>
          <strong>Back up your log.</strong> It's been a while since your last export. Save a copy to Files in Settings.
        </BannerButton>
      )}

      {data.active ? (
        <ActiveCard session={data.active} />
      ) : next ? (
        <NextCard next={next} />
      ) : (
        <Card>
          <span class="muted">Your program has no workouts yet. Add one in the Program tab.</span>
        </Card>
      )}

      {data.history.length === 0 && !data.active && (
        <Footnote>
          Your first workouts start light on purpose so you can practise form while the bar gets a little heavier every session.
          If you've lifted before, set your own starting weights in the{' '}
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
      <span class="num">
        {lift.sets}×{lift.reps}&nbsp; {lift.weight > 0 ? formatWeight(lift.weight, store.unit) : 'Bodyweight'}
      </span>
    </div>
  );
}

function NextCard({ next }: { next: Upcoming }) {
  const store = useStore();
  const { settings, program } = store.data;
  const [picking, setPicking] = useState(false);
  const now = store.now();
  const totalSets = next.lifts.reduce((a, l) => a + l.sets, 0);
  const minutes = estimatedMinutes(totalSets, settings.restSuccess, settings.warmupsEnabled);
  const isToday = !next.date || isSameDay(next.date, new Date(now));
  const trend = (l: Lift) => direction(l.weight, store.lastEntry(l.id)?.weight, store.loadingStep);

  return (
    <Card>
      <div class="card-head">
        <div class="grow">
          <h2 class="card-title">Next workout</h2>
          {next.date && <span class="muted small">{longDay(next.date)}</span>}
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
      <button type="button" class="btn primary block" disabled={next.lifts.length === 0} onClick={() => store.startWorkout()}>
        Start workout {next.workout.name}
      </button>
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
          <span class="num muted">
            {l.sets.length}×{l.targetReps} {l.weight > 0 ? formatWeight(l.weight, store.unit) : 'Bodyweight'}
          </span>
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
