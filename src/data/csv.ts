/** Workout history as a spreadsheet (.csv). */

import { isSuccess, totalReps } from '../domain/progression';
import { setWeightOf } from '../domain/sets';
import { bestOneRepMax } from '../domain/stats';
import type { AppData } from '../domain/types';
import { dateTimeKey } from '../lib/dates';
import { formatReps } from '../lib/format';
import { clean } from '../lib/numbers';

/** Quotes a field, and stops spreadsheet apps from treating text as a formula. */
export function escapeCSV(field: string): string {
  let v = field;
  if (/^[=+\-@\t\r]/.test(v) && !Number.isFinite(Number(v))) v = `'${v}`;
  if (/[",\n\r]/.test(v)) return `"${v.replace(/"/g, '""')}"`;
  return v;
}

/** One row per exercise per workout. Reps are as logged (more than the target counts as more); weights are per set. */
export function historyCSV(data: AppData): string {
  const u = data.settings.unit;
  const header = `Date,Workout,Exercise,Weight (${u}),Sets,Reps per set,Weight per set (${u}),Total reps,Completed,Est. 1RM (${u}),Note`;
  const rows = [header];
  for (const s of [...data.history].sort((a, b) => a.startedAt - b.startedAt)) {
    for (const l of s.lifts) {
      rows.push(
        [
          dateTimeKey(s.startedAt),
          s.workoutName,
          l.name,
          clean(l.weight),
          String(l.sets.length),
          formatReps(l.sets, '/'),
          l.sets.map((_, i) => clean(setWeightOf(l, i))).join('/'),
          String(totalReps(l)),
          isSuccess(l) ? 'yes' : 'no',
          clean(bestOneRepMax(l)),
          s.note,
        ]
          .map(escapeCSV)
          .join(','),
      );
    }
  }
  return `${rows.join('\n')}\n`;
}
