import { useMemo } from 'preact/hooks';
import { useNav, useStore } from '../../../app/context';
import { isSuccess, wasAttempted } from '../../../domain/progression';
import { type LiftRecord, personalRecords } from '../../../domain/stats';
import type { Session } from '../../../domain/types';
import { formatReps, formatWeight, monthYear, plural, shortDay } from '../../../lib/format';
import { Empty, PageTitle, SectionTitle } from '../../components/layout';

const NOTE_PREVIEW = 80;

interface MonthGroup {
  month: string;
  sessions: Session[];
}

function byMonth(sessions: readonly Session[]): MonthGroup[] {
  const groups: MonthGroup[] = [];
  for (const s of sessions) {
    const month = monthYear(s.startedAt);
    const current = groups.at(-1);
    if (current?.month === month) current.sessions.push(s);
    else groups.push({ month, sessions: [s] });
  }
  return groups;
}

export function HistoryScreen() {
  const store = useStore();
  const sessions = [...store.data.history].reverse();
  const history = store.data.history;
  const records = useMemo(() => personalRecords(history), [history]);

  if (sessions.length === 0) {
    const next = store.upcoming(1)[0];
    return (
      <>
        <PageTitle>History</PageTitle>
        <Empty
          icon="calendar"
          title="No workouts yet"
          action={
            store.data.active ? (
              <button type="button" class="btn primary" onClick={() => store.startWorkout()}>
                Continue workout
              </button>
            ) : (
              next &&
              next.lifts.length > 0 && (
                <button type="button" class="btn primary" onClick={() => store.startWorkout()}>
                  Start workout {next.workout.name}
                </button>
              )
            )
          }
        >
          Every workout you finish is saved here, with its sets, weights and notes.
        </Empty>
      </>
    );
  }

  return (
    <>
      <PageTitle>History</PageTitle>
      <p class="muted small subtitle">{plural(sessions.length, 'workout')} logged</p>
      {byMonth(sessions).map((g) => (
        <section key={g.month}>
          <SectionTitle>
            {g.month} · {g.sessions.length}
          </SectionTitle>
          <div class="list">
            {g.sessions.map((s) => (
              <SessionRow key={s.id} session={s} records={records.get(s.id)} />
            ))}
          </div>
        </section>
      ))}
    </>
  );
}

function SessionRow({ session: s, records }: { session: Session; records: LiftRecord[] | undefined }) {
  const store = useStore();
  const nav = useNav();
  return (
    <button type="button" class="row link top" onClick={() => nav.push({ kind: 'session', id: s.id })}>
      <span class="grow">
        <span class="session-head">
          <strong>{s.workoutName}</strong>
          <span class="muted small">{shortDay(s.startedAt)}</span>
        </span>
        {s.lifts.filter(wasAttempted).map((l) => {
          const ok = isSuccess(l);
          return (
            <span key={l.id} class="session-lift small">
              <span class={ok ? 'dot ok' : 'dot bad'} aria-hidden="true">
                ●
              </span>
              <span class="sr-only">{ok ? 'Completed: ' : 'Missed reps: '}</span>
              {l.name}
              {records?.some((r) => r.liftId === l.liftId) && (
                <span class="pr-star" role="img" aria-label="Personal record">
                  ★
                </span>
              )}{' '}
              <span class="muted num">
                {formatWeight(l.weight, store.unit)} · {formatReps(l.sets)}
              </span>
            </span>
          );
        })}
        {s.note && (
          <span class="session-note tiny muted">
            “{s.note.length > NOTE_PREVIEW ? `${s.note.slice(0, NOTE_PREVIEW)}…` : s.note}”
          </span>
        )}
      </span>
    </button>
  );
}
