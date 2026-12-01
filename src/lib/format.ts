/** Display formatting. Keeps wording and date styles consistent across screens. */

import { clean } from './numbers';

/** plural(1, 'workout') → "1 workout"; plural(3, 'set') → "3 sets". */
export function plural(count: number, noun: string, pluralNoun = `${noun}s`): string {
  return `${count} ${count === 1 ? noun : pluralNoun}`;
}

/**
 * A weight for display: quarter steps (1.25, 2.5, 47.75) are shown exactly, anything else
 * (e.g. converted from the other unit) to one decimal place.
 */
export function displayNumber(value: number): string {
  const quarter = Math.round(value * 4) / 4;
  return clean(Math.abs(quarter - value) < 0.005 ? quarter : Math.round(value * 10) / 10);
}

export function formatWeight(weight: number, unit: string): string {
  return `${displayNumber(weight)} ${unit}`;
}

/** Reps per set, e.g. "5 5 5 4 x" (x = not logged). */
export function formatReps(sets: readonly (number | null)[], separator = ' '): string {
  return sets.map((r) => (r === null ? 'x' : String(r))).join(separator);
}

/** "Fri, Nov 27" */
export const shortDay = (t: number | Date) =>
  new Date(t).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

/** "Friday, Nov 27" */
export const longDay = (t: number | Date) =>
  new Date(t).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });

/** "Nov 27, 2026" */
export const mediumDate = (t: number | Date) => new Date(t).toLocaleDateString(undefined, { dateStyle: 'medium' });

/** "Nov 27, 2026, 6:05 PM" */
export const mediumDateTime = (t: number | Date) =>
  new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** "November 2026" */
export const monthYear = (t: number | Date) => new Date(t).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });

/** "27 Nov", with the year added when it isn't the current one. */
export function compactDate(t: number, now: number): string {
  const sameYear = new Date(t).getFullYear() === new Date(now).getFullYear();
  return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', ...(sameYear ? {} : { year: 'numeric' }) });
}

/** "6:05 PM" */
export const clockTime = (t: number | Date) => new Date(t).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

/** Chart axis label: "Nov 27" */
export const axisDate = (t: number) => new Date(t).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

/** 95 minutes → "1h 35m"; 12 minutes → "12m". */
export function formatDuration(ms: number): string {
  const minutes = Math.max(0, Math.floor(ms / 60_000));
  return minutes < 60 ? `${minutes}m` : `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

/** 95 seconds → "1:35". */
export function mmss(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
