// Export and import files.

import type { AppData } from './model';
import { ValidationError, validateData } from './model';
import { bestSetReps, clean, estimatedOneRepMax, isSuccess, totalReps } from './engine';
import { dayKey } from './storage';

export const BACKUP_FORMAT = 'fivefold-backup';
export const MAX_IMPORT_BYTES = 20_000_000;

export interface BackupEnvelope {
  format: typeof BACKUP_FORMAT;
  exportedAt: number;
  data: AppData;
}

export function backupJSON(data: AppData, now = Date.now()): string {
  const envelope: BackupEnvelope = { format: BACKUP_FORMAT, exportedAt: now, data: { ...data, active: null, settings: { ...data.settings, lastExportAt: now } } };
  return JSON.stringify(envelope, null, 2);
}

/** Reads an exported backup (or a raw data object). Throws ValidationError with a readable message. */
export function parseBackup(text: string): AppData {
  if (text.length > MAX_IMPORT_BYTES) throw new ValidationError('That file is too large to be a Fivefold backup.');
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new ValidationError("That file isn't a Fivefold backup (it isn't readable JSON).");
  }
  if (raw && typeof raw === 'object' && (raw as { format?: unknown }).format === BACKUP_FORMAT) {
    return validateData((raw as { data?: unknown }).data);
  }
  return validateData(raw);
}

function pad(n: number) {
  return String(n).padStart(2, '0');
}

function csvDate(t: number) {
  const d = new Date(t);
  return `${dayKey(t)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function escapeCSV(field: string): string {
  let v = field;
  // Stop spreadsheet apps from treating text as a formula.
  if (/^[=+\-@\t\r]/.test(v) && !Number.isFinite(Number(v))) v = `'${v}`;
  if (/[",\n\r]/.test(v)) return `"${v.replace(/"/g, '""')}"`;
  return v;
}

/** One row per exercise per workout, for spreadsheets. */
export function historyCSV(data: AppData): string {
  const u = data.settings.unit;
  const rows = [`Date,Workout,Exercise,Weight (${u}),Sets,Reps per set,Total reps,Completed,Est. 1RM (${u}),Note`];
  for (const s of [...data.history].sort((a, b) => a.startedAt - b.startedAt)) {
    for (const l of s.lifts) {
      const fields = [
        csvDate(s.startedAt),
        s.workoutName,
        l.name,
        clean(l.weight),
        String(l.sets.length),
        l.sets.map((r) => (r === null ? 'x' : String(r))).join('/'),
        String(totalReps(l)),
        isSuccess(l) ? 'yes' : 'no',
        clean(estimatedOneRepMax(l.weight, bestSetReps(l))),
        s.note,
      ];
      rows.push(fields.map(escapeCSV).join(','));
    }
  }
  return rows.join('\n') + '\n';
}

export interface ExportFiles {
  json: File;
  csv: File;
}

export function makeExportFiles(data: AppData, now = Date.now()): ExportFiles {
  const day = dayKey(now);
  return {
    json: new File([backupJSON(data, now)], `Fivefold Backup ${day}.json`, { type: 'application/json' }),
    csv: new File([historyCSV(data)], `Fivefold History ${day}.csv`, { type: 'text/csv' }),
  };
}
