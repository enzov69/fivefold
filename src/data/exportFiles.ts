import type { AppData } from '../domain/types';
import { dayKey } from '../lib/dates';
import { backupJSON } from './backupFile';
import { historyCSV } from './csv';

/** The two files an export produces: a restorable backup and a spreadsheet of history. */
export function makeExportFiles(data: AppData, now: number): [backup: File, history: File] {
  const day = dayKey(now);
  return [
    new File([backupJSON(data, now)], `Fivefold Backup ${day}.json`, { type: 'application/json' }),
    new File([historyCSV(data)], `Fivefold History ${day}.csv`, { type: 'text/csv' }),
  ];
}
