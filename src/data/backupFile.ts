/** The exported backup file (.json) and reading it back. */

import { LIMITS } from '../domain/limits';
import type { AppData } from '../domain/types';
import { ValidationError, validateData } from '../domain/validate';

const BACKUP_FORMAT = 'fivefold-backup';

interface BackupEnvelope {
  format: typeof BACKUP_FORMAT;
  exportedAt: number;
  data: AppData;
}

/** The backup file's text. An open workout isn't included; the export time is, so restoring keeps the reminder quiet. */
export function backupJSON(data: AppData, now: number): string {
  const envelope: BackupEnvelope = {
    format: BACKUP_FORMAT,
    exportedAt: now,
    data: { ...data, active: null, settings: { ...data.settings, lastExportAt: now } },
  };
  return JSON.stringify(envelope, null, 2);
}

/** Reads an exported backup (or a raw data object). Throws ValidationError with a readable message. */
export function parseBackup(text: string): AppData {
  if (text.length > LIMITS.importBytes) throw new ValidationError('That file is too large to be a Fivefold backup.');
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
