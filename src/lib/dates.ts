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

// ---------------------------------------------------------------- month calendar

interface WeekInfo {
  /** 1 = Monday … 7 = Sunday. */
  firstDay?: number;
}

/**
 * The first day of the week for a locale (0 = Sunday … 6 = Saturday), from Intl.Locale week
 * info where the browser has it, otherwise Monday.
 */
export function firstDayOfWeek(locale?: string): number {
  try {
    const loc = new Intl.Locale(locale ?? navigatorLocale()) as Intl.Locale & {
      getWeekInfo?: () => WeekInfo;
      weekInfo?: WeekInfo;
    };
    const first = loc.getWeekInfo?.().firstDay ?? loc.weekInfo?.firstDay;
    if (typeof first === 'number' && first >= 1 && first <= 7) return first % 7;
  } catch {
    // An unknown locale tag: use the fallback.
  }
  return 1;
}

function navigatorLocale(): string {
  return (typeof navigator !== 'undefined' && navigator.language) || Intl.DateTimeFormat().resolvedOptions().locale;
}

/** Midnight on the 1st of the month `offset` months from `date`'s month. */
export function addMonths(date: Date, offset: number): Date {
  return new Date(date.getFullYear(), date.getMonth() + offset, 1);
}

/**
 * The weeks of a month for a calendar grid: rows of 7 days starting on `weekStart`
 * (0 = Sunday), with null for the blank cells before the 1st and after the last day.
 */
export function monthWeeks(year: number, month: number, weekStart: number): (Date | null)[][] {
  const first = new Date(year, month, 1);
  const days = new Date(year, month + 1, 0).getDate();
  const lead = (first.getDay() - weekStart + 7) % 7;
  const cells: (Date | null)[] = Array.from({ length: lead }, () => null);
  for (let d = 1; d <= days; d++) cells.push(new Date(year, month, d));
  while (cells.length % 7 !== 0) cells.push(null);
  const weeks: (Date | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** Weekday numbers (0 = Sunday) in calendar column order, starting on `weekStart`. */
export const weekdayOrder = (weekStart: number): number[] => Array.from({ length: 7 }, (_, i) => (weekStart + i) % 7);
