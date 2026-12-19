import { useMemo, useState } from 'preact/hooks';
import { useNav, useStore } from '../../../app/context';
import { isSuccess, wasAttempted } from '../../../domain/progression';
import { type LiftRecord, personalRecords } from '../../../domain/stats';
import type { Session } from '../../../domain/types';
import { addMonths, dayKey, firstDayOfWeek } from '../../../lib/dates';
import { formatReps, formatWeight, longDay, monthYear, plural, shortDay } from '../../../lib/format';
import { Segmented } from '../../components/controls';
import { Empty, PageTitle, SectionAction, SectionTitle } from '../../components/layout';
import { MonthCalendar, sessionsByDay } from '../../components/MonthCalendar';

type View = 'list' | 'calendar' | 'notes';
const VIEWS = [
  { value: 'list', label: 'List' },
  { value: 'calendar', label: 'Calendar' },
  { value: 'notes', label: 'Notes' },
] as const;

/** The view and month last shown, kept while the app is open (like a native tab). */
const remembered: { view: View; month: number | null } = { view: 'list', month: null };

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
  const [view, setViewState] = useState<View>(remembered.view);
  const setView = (v: View) => {
    remembered.view = v;
    setViewState(v);
  };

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
      <Segmented label="History view" options={VIEWS} value={view} onChange={setView} />
      {view === 'list' &&
        byMonth(sessions).map((g) => (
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
      {view === 'calendar' && <CalendarView sessions={sessions} records={records} />}
      {view === 'notes' && <NotesView sessions={sessions} />}
    </>
  );
}

/** A month grid of training days, with that month's (or a picked day's) workouts below. */
function CalendarView({ sessions, records }: { sessions: readonly Session[]; records: Map<string, LiftRecord[]> }) {
  const store = useStore();
  const nav = useNav();
  const now = store.now();
  const [month, setMonthState] = useState(() => new Date(remembered.month ?? addMonths(new Date(now), 0).getTime()));
  const [picked, setPicked] = useState<string | null>(null);
  const weekStart = useMemo(() => firstDayOfWeek(), []);
  const byDay = useMemo(() => sessionsByDay(sessions), [sessions]);

  const setMonth = (m: Date) => {
    remembered.month = m.getTime();
    setMonthState(m);
    setPicked(null);
  };
  const inMonth = sessions.filter((s) => {
    const d = new Date(s.startedAt);
    return d.getFullYear() === month.getFullYear() && d.getMonth() === month.getMonth();
  });
  const pickedList = picked ? (byDay.get(picked) ?? []) : null;
  const shown = pickedList ?? inMonth;
  const first = pickedList?.[0];

  return (
    <>
      <MonthCalendar
        month={month}
        byDay={byDay}
        now={now}
        weekStart={weekStart}
        selected={picked}
        onMonth={setMonth}
        onPick={(day, list) => {
          const only = list.length === 1 ? list[0] : undefined;
          if (only) nav.push({ kind: 'session', id: only.id });
          else {
            const key = dayKey(day.getTime());
            setPicked((p) => (p === key ? null : key));
          }
        }}
      />
      <div class="calendar-legend tiny muted" aria-hidden="true">
        <span>
          <span class="calendar-dot" /> All reps
        </span>
        <span>
          <span class="calendar-dot missed" /> Missed reps
        </span>
      </div>
      {shown.length > 0 ? (
        <section>
          <SectionTitle
            action={
              first && (
                <SectionAction label="Show the whole month" onClick={() => setPicked(null)}>
                  Show month
                </SectionAction>
              )
            }
          >
            {first ? longDay(first.startedAt) : `In ${monthYear(month)}`}
          </SectionTitle>
          <div class="list">
            {shown.map((s) => (
              <SessionRow key={s.id} session={s} records={records.get(s.id)} />
            ))}
          </div>
        </section>
      ) : (
        <p class="muted small calendar-none">No workouts in {monthYear(month)}.</p>
      )}
    </>
  );
}

/** Only the workouts with a note, the note in full. */
function NotesView({ sessions }: { sessions: readonly Session[] }) {
  const nav = useNav();
  const withNotes = sessions.filter((s) => s.note.trim() !== '');
  if (withNotes.length === 0) {
    return (
      <Empty icon="program" title="No notes yet">
        Notes you add to a workout, while lifting or afterwards, are gathered here.
      </Empty>
    );
  }
  return (
    <section>
      <SectionTitle>{plural(withNotes.length, 'note')}</SectionTitle>
      <div class="list">
        {withNotes.map((s) => (
          <button type="button" key={s.id} class="row link top" onClick={() => nav.push({ kind: 'session', id: s.id })}>
            <span class="grow">
              <span class="session-head">
                <strong>{s.workoutName}</strong>
                <span class="muted small">{shortDay(s.startedAt)}</span>
              </span>
              <span class="note-text">{s.note}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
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
