import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { MAX_DAILY_BACKUPS, Storage } from '../src/storage';
import { defaultData, validateData, ValidationError, type AppData } from '../src/model';
import { backupJSON, escapeCSV, historyCSV, parseBackup } from '../src/backup';

class MemoryStorage implements globalThis.Storage {
  private m = new Map<string, string>();
  quotaBytes = Infinity;
  get length() { return this.m.size; }
  clear() { this.m.clear(); }
  getItem(k: string) { return this.m.get(k) ?? null; }
  key(i: number) { return [...this.m.keys()][i] ?? null; }
  removeItem(k: string) { this.m.delete(k); }
  setItem(k: string, v: string) {
    if (v.length > this.quotaBytes) throw new Error('QuotaExceededError');
    this.m.set(k, v);
  }
}

function sample(): AppData {
  const d = defaultData('kg');
  d.history.push({
    id: 's1', workoutId: d.program.workouts[0]!.id, workoutName: 'Workout A',
    startedAt: Date.UTC(2026, 10, 20, 8), finishedAt: Date.UTC(2026, 10, 20, 9),
    lifts: [{ id: 'e1', liftId: d.lifts[0]!.id, name: 'Squat', weight: 60, targetReps: 5, sets: [5, 5, 5, 4, null], warmupsDone: [] }],
    note: 'Felt good, "heavy"', rest: null, outcome: ['Squat: 60 kg again'],
  });
  d.bodyWeights.push({ id: 'b1', date: Date.UTC(2026, 10, 20), weight: 74.6 });
  return d;
}

let idb: IDBFactory;
let local: MemoryStorage;
beforeEach(() => {
  idb = new IDBFactory();
  local = new MemoryStorage();
});

describe('storage', () => {
  it('first launch has no data and no problem', async () => {
    expect(await new Storage(idb, local).load()).toEqual({ data: null, problem: null });
  });

  it('round-trips data', async () => {
    const s = new Storage(idb, local);
    await s.save(sample());
    const fresh = new Storage(idb, local);
    const r = await fresh.load();
    expect(r.problem).toBeNull();
    expect(r.data!.history[0]!.lifts[0]!.sets).toEqual([5, 5, 5, 4, null]);
    expect(r.data!.bodyWeights[0]!.weight).toBe(74.6);
  });

  it('falls back to the second copy when the database is empty', async () => {
    await new Storage(idb, local).save(sample());
    const r = await new Storage(new IDBFactory(), local).load();
    expect(r.data!.history).toHaveLength(1);
  });

  it('falls back to the second copy when the main copy is damaged', async () => {
    const s = new Storage(idb, local);
    await s.save(sample());
    // Corrupt the main copy directly.
    const db: IDBDatabase = await new Promise((res) => { const r = idb.open('fivefold', 1); r.onsuccess = () => res(r.result); });
    await new Promise<void>((res) => { const tx = db.transaction('main', 'readwrite'); tx.objectStore('main').put({ junk: true }, 'data'); tx.oncomplete = () => res(); });
    const r = await new Storage(idb, local).load();
    expect(r.data!.history).toHaveLength(1);
    expect(r.problem).toMatch(/second copy/);
  });

  it('falls back to the newest daily backup when both copies are damaged', async () => {
    const s = new Storage(idb, local);
    const d = sample();
    await s.save(d);
    await s.makeDailyBackupIfNeeded(d, Date.UTC(2026, 10, 20));
    const db: IDBDatabase = await new Promise((res) => { const r = idb.open('fivefold', 1); r.onsuccess = () => res(r.result); });
    await new Promise<void>((res) => { const tx = db.transaction('main', 'readwrite'); tx.objectStore('main').put('garbage', 'data'); tx.oncomplete = () => res(); });
    local.setItem('fivefold-data', '{ not json');
    const r = await new Storage(idb, local).load();
    expect(r.data!.history).toHaveLength(1);
    expect(r.problem).toMatch(/automatic backup/);
    expect(local.getItem('fivefold-data-unreadable')).toBe('{ not json');
  });

  it('still saves when the second copy is full', async () => {
    local.quotaBytes = 10;
    const s = new Storage(idb, local);
    await s.save(sample());
    expect((await new Storage(idb, local).load()).data!.history).toHaveLength(1);
  });

  it('keeps only the newest daily backups', async () => {
    const s = new Storage(idb, local);
    for (let day = 0; day < 20; day++) await s.makeDailyBackupIfNeeded(sample(), Date.UTC(2026, 9, 1 + day, 12));
    const list = await s.listBackups();
    expect(list).toHaveLength(MAX_DAILY_BACKUPS);
    expect(list[0]!.savedAt).toBeGreaterThan(list[13]!.savedAt);
    expect(list[0]!.workouts).toBe(1);
  });

  it('makes one daily backup per day', async () => {
    const s = new Storage(idb, local);
    await s.makeDailyBackupIfNeeded(sample(), Date.UTC(2026, 9, 1, 8));
    await s.makeDailyBackupIfNeeded(sample(), Date.UTC(2026, 9, 1, 9));
    expect(await s.listBackups()).toHaveLength(1);
  });
});

describe('validation', () => {
  it('accepts its own data', () => {
    expect(validateData(JSON.parse(JSON.stringify(sample()))).history).toHaveLength(1);
  });
  it('rejects newer formats', () => {
    expect(() => validateData({ ...sample(), schemaVersion: 99 })).toThrow(/newer version/);
  });
  it('rejects garbage', () => {
    for (const bad of [null, 42, 'x', [], {}, { schemaVersion: 1 }]) expect(() => validateData(bad)).toThrow(ValidationError);
  });
  it('rejects nonsense numbers', () => {
    const d = JSON.parse(JSON.stringify(sample()));
    d.lifts[0].weight = 'heavy';
    expect(() => validateData(d)).toThrow(/weight/);
    d.lifts[0].weight = 1e99;
    expect(() => validateData(d)).toThrow();
  });
  it('drops references to missing exercises and unknown fields', () => {
    const d = JSON.parse(JSON.stringify(sample()));
    d.program.workouts[0].liftIds.push('ghost');
    d.evil = { __proto__: { polluted: true } };
    d.lifts[0].extra = '<script>';
    const v = validateData(d) as AppData & Record<string, unknown>;
    expect(v.program.workouts[0]!.liftIds).not.toContain('ghost');
    expect(v.evil).toBeUndefined();
    expect((v.lifts[0] as unknown as Record<string, unknown>).extra).toBeUndefined();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
  it('trims very long text', () => {
    const d = JSON.parse(JSON.stringify(sample()));
    d.history[0].note = 'x'.repeat(100000);
    expect(validateData(d).history[0]!.note.length).toBe(2000);
  });
});

describe('backup files', () => {
  it('round-trips and leaves out an unfinished workout', () => {
    const d = sample();
    d.active = { ...d.history[0]!, id: 'a', finishedAt: null };
    const back = parseBackup(backupJSON(d));
    expect(back.history).toHaveLength(1);
    expect(back.active).toBeNull();
  });
  it('accepts a raw data file', () => {
    expect(parseBackup(JSON.stringify(sample())).history).toHaveLength(1);
  });
  it('explains unreadable files', () => {
    expect(() => parseBackup('hello')).toThrow(/isn't a Fivefold backup/);
  });
  it('writes spreadsheet-safe CSV', () => {
    const lines = historyCSV(sample()).trim().split('\n');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain('5/5/5/4/x');
    expect(lines[1]).toContain('"Felt good, ""heavy"""');
    expect(escapeCSV('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(escapeCSV('-5')).toBe('-5');
  });
});
