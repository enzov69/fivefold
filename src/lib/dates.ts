/** Calendar helpers. All work in the device's local time zone. */

export const DAY_MS = 86_400_000;

export function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Whole calendar days from `a` to `b` (DST-safe). */
export function daysBetween(a: Date, b: Date): number {
  return Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / DAY_MS);
}

export function isSameDay(a: Date, b: Date): boolean {
  return daysBetween(a, b) === 0;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** "2026-11-27" in local time. Used for file names and daily backup keys. */
export function dayKey(time: number): string {
  const d = new Date(time);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** "2026-11-27 18:05" in local time. */
export function dateTimeKey(time: number): string {
  const d = new Date(time);
  return `${dayKey(time)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Upcoming dates that fall on the chosen weekdays (0 = Sunday). */
export function nextWeekdays(from: Date, weekdays: readonly number[], count: number, includeToday: boolean): Date[] {
  if (weekdays.length === 0 || count <= 0) return [];
  const dates: Date[] = [];
  const day = startOfDay(from);
  if (!includeToday) day.setDate(day.getDate() + 1);
  for (let guard = 0; dates.length < count && guard < 400; guard++) {
    if (weekdays.includes(day.getDay())) dates.push(new Date(day));
    day.setDate(day.getDate() + 1);
  }
  return dates;
}

export type Range = '3M' | '6M' | '1Y' | 'All';
export const RANGES: readonly Range[] = ['3M', '6M', '1Y', 'All'];

/** The first moment included in a chart range ending now. */
export function rangeStart(range: Range, now: number): number {
  const d = new Date(now);
  switch (range) {
    case '3M':
      d.setMonth(d.getMonth() - 3);
      break;
    case '6M':
      d.setMonth(d.getMonth() - 6);
      break;
    case '1Y':
      d.setFullYear(d.getFullYear() - 1);
      break;
    case 'All':
      return 0;
  }
  return d.getTime();
}

/** Every chart opens on the same range. */
export const DEFAULT_RANGE: Range = '6M';
