import { describe, expect, it } from 'vitest';
import { backupJSON, parseBackup } from '../../src/data/backupFile';
import { escapeCSV, historyCSV } from '../../src/data/csv';
import { makeExportFiles } from '../../src/data/exportFiles';
import { LIMITS } from '../../src/domain/limits';
import { NOW, sampleData } from '../helpers/builders';

describe('backup file', () => {
  it('round-trips, leaves out an unfinished workout and records the export time', () => {
    const d = sampleData();
    const first = d.history[0];
    if (first) d.active = { ...first, id: 'a', finishedAt: null };
    const back = parseBackup(backupJSON(d, NOW));
    expect(back.history).toHaveLength(1);
    expect(back.active).toBeNull();
    expect(back.settings.lastExportAt).toBe(NOW);
  });

  it('accepts a raw data file', () => {
    expect(parseBackup(JSON.stringify(sampleData())).history).toHaveLength(1);
  });

  it('explains unreadable and oversized files', () => {
    expect(() => parseBackup('hello')).toThrow(/isn't a Fivefold backup/);
    expect(() => parseBackup(' '.repeat(LIMITS.importBytes + 1))).toThrow(/too large/);
    expect(() => parseBackup('{"format":"fivefold-backup","data":{}}')).toThrow();
  });
});

describe('history spreadsheet', () => {
  it('writes one row per exercise with spreadsheet-safe text', () => {
    const lines = historyCSV(sampleData()).trim().split('\n');
    expect(lines[0]).toBe(
      'Date,Workout,Exercise,Weight (kg),Sets,Reps per set,Weight per set (kg),Total reps,Completed,Est. 1RM (kg),Note',
    );
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain(',Squat,60,5,5/5/5/4/x,60/60/60/60/60,19,no,70,');
    expect(lines[1]).toContain('"Felt good, ""heavy"""');
  });

  it('shows extra reps and per-set weights as logged, with the 1RM from the best set', () => {
    const d = sampleData();
    const s = d.history[0];
    const e = s?.lifts[0];
    if (!e) throw new Error('sample changed');
    e.sets = [5, 5, 5, 5, 8];
    e.setWeights = [null, null, null, null, 75];
    const row = historyCSV(d).trim().split('\n')[1];
    // 75 × (1 + 8/30) = 95
    expect(row).toContain(',Squat,60,5,5/5/5/5/8,60/60/60/60/75,28,yes,95,');
  });

  it('stops text being run as a formula', () => {
    expect(escapeCSV('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(escapeCSV('@cmd')).toBe("'@cmd");
    expect(escapeCSV('-5')).toBe('-5');
    expect(escapeCSV('plain')).toBe('plain');
  });

  it('names export files by date', () => {
    const [backup, history] = makeExportFiles(sampleData(), NOW);
    expect(backup.name).toBe('Fivefold Backup 2026-11-26.json');
    expect(history.name).toBe('Fivefold History 2026-11-26.csv');
  });
});
