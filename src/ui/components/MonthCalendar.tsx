import { useMemo } from 'preact/hooks';
import { workoutResult } from '../../domain/stats';
import type { Session } from '../../domain/types';
import { addMonths, dayKey, isSameDay, monthWeeks, weekdayOrder } from '../../lib/dates';
import { monthYear, plural } from '../../lib/format';
import { Icon } from './Icon';

/** Weekday names in the device's language (4 Jan 2026 was a Sunday). */
const weekdayName = (day: number, style: 'narrow' | 'long') =>
  new Date(2026, 0, 4 + day).toLocaleDateString(undefined, { weekday: style });

/** Several workouts on one day show a dot each, up to this many. */
const MAX_DOTS = 3;

const dayLabel = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });

/** Workouts grouped by local calendar day ("2026-12-01"), oldest first within a day. */
export function sessionsByDay(sessions: readonly Session[]): Map<string, Session[]> {
  const out = new Map<string, Session[]>();
  for (const s of sessions) {
    const key = dayKey(s.startedAt);
    const list = out.get(key);
    if (list) list.push(s);
    else out.set(key, [s]);
  }
  return out;
}

/** True when any workout that day had missed reps. */
const dayMissed = (list: readonly Session[]) => list.some((s) => workoutResult(s) === 'missed');

/**
 * A month of training at a glance: a dot on each day with a workout (mint when every lift
 * made its reps, amber when any missed), today ringed. Days with workouts are buttons.
 */
export function MonthCalendar({
  month,
  byDay,
  now,
  weekStart,
  selected,
  onMonth,
  onPick,
}: {
  /** Any moment in the month shown. */
  month: Date;
  byDay: ReadonlyMap<string, readonly Session[]>;
  now: number;
  weekStart: number;
  /** A day picked for its list of workouts, highlighted. */
  selected: string | null;
  onMonth: (month: Date) => void;
  onPick: (day: Date, sessions: readonly Session[]) => void;
}) {
  const year = month.getFullYear();
  const m = month.getMonth();
  const weeks = useMemo(() => monthWeeks(year, m, weekStart), [year, m, weekStart]);
  const order = weekdayOrder(weekStart);
  const today = new Date(now);
  const isCurrentMonth = today.getFullYear() === year && today.getMonth() === m;
  const count = weeks.flat().reduce((n, d) => n + (d ? (byDay.get(dayKey(d.getTime()))?.length ?? 0) : 0), 0);
  const title = monthYear(month);

  return (
    <div class="calendar card" aria-label={`${title} calendar`} role="group">
      <div class="calendar-head">
        <button type="button" class="icon-btn" aria-label="Previous month" onClick={() => onMonth(addMonths(month, -1))}>
          <Icon name="back" size={20} />
        </button>
        <div class="calendar-title grow" aria-live="polite">
          <strong>{title}</strong>
          <span class="muted small">{count === 0 ? 'No workouts' : plural(count, 'workout')}</span>
        </div>
        <button
          type="button"
          class="icon-btn"
          aria-label="Next month"
          disabled={isCurrentMonth || month.getTime() > now}
          onClick={() => onMonth(addMonths(month, 1))}
        >
          <Icon name="forward" size={20} />
        </button>
      </div>
      <table class="calendar-grid">
        <thead>
          <tr>
            {order.map((d) => (
              <th key={d} scope="col" abbr={weekdayName(d, 'long')}>
                {weekdayName(d, 'narrow')}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week, w) => (
            <tr key={w}>
              {week.map((day, i) => {
                if (!day) return <td key={`b${i}`} />;
                const key = dayKey(day.getTime());
                const list = byDay.get(key);
                const isToday = isSameDay(day, today);
                const future = !isToday && day.getTime() > now;
                const cls = ['calendar-day', isToday ? 'today' : '', future ? 'future' : '', selected === key ? 'selected' : '']
                  .filter(Boolean)
                  .join(' ');
                if (!list) {
                  return (
                    <td key={key}>
                      <span class={cls} aria-current={isToday ? 'date' : undefined}>
                        <span class="calendar-num">{day.getDate()}</span>
                      </span>
                    </td>
                  );
                }
                const missed = dayMissed(list);
                const names = list.map((s) => s.workoutName).join(', ');
                return (
                  <td key={key}>
                    <button
                      type="button"
                      class={`${cls} trained`}
                      aria-current={isToday ? 'date' : undefined}
                      aria-pressed={list.length > 1 ? selected === key : undefined}
                      aria-label={`${dayLabel(day)}: ${names}, ${missed ? 'missed reps' : 'all reps completed'}`}
                      onClick={() => onPick(day, list)}
                    >
                      <span class="calendar-num">{day.getDate()}</span>
                      <span class="calendar-dots" aria-hidden="true">
                        {list.slice(0, MAX_DOTS).map((s) => (
                          <span key={s.id} class={workoutResult(s) === 'missed' ? 'calendar-dot missed' : 'calendar-dot'} />
                        ))}
                      </span>
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
