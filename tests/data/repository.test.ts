import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { MAX_DAILY_BACKUPS, MAX_RESTORE_POINTS, Repository, STORAGE_KEYS } from '../../src/data/repository';
import { LIMITS } from '../../src/domain/limits';
import { Store } from '../../src/state/store';
import { DAY, NOW, sampleData } from '../helpers/builders';
import { MemoryStorage, readMainKeys, unavailableIDB, writePrimary } from '../helpers/storage';

let idb: IDBFactory;
let local: MemoryStorage;
const repo = () => new Repository(idb, local);

type Internals = { db: () => Promise<IDBDatabase | null> };

/** Closes the repository's open connection, as iOS does to a suspended app. */
async function dropConnection(r: Repository): Promise<void> {
  (await (r as unknown as Internals).db())?.close();
}

/** Makes reads of the main copy throw, on every connection, as if the storage engine were stuck. */
async function breakMainReads(r: Repository): Promise<void> {
  const inner = r as unknown as Internals;
  const real = await inner.db();
  inner.db = async () =>
    ({
      transaction: (name: string, mode: IDBTransactionMode) => {
        if (name === STORAGE_KEYS.mainStore && mode === 'readonly') throw new DOMException('lost', 'UnknownError');
        return real?.transaction(name, mode);
      },
      close: () => undefined,
    }) as unknown as IDBDatabase;
}

/** The main copy, read straight from the database. */
async function primaryName(): Promise<string | undefined> {
  const loaded = await new Repository(idb, new MemoryStorage()).load();
  return loaded.data?.program.name;
}

beforeEach(() => {
  idb = new IDBFactory();
  local = new MemoryStorage();
});

describe('save and load', () => {
  it('has no data and no problem on first launch', async () => {
    expect(await repo().load()).toEqual({ data: null, problem: null });
  });

  it('round-trips data and stamps each save', async () => {
    const r = repo();
    await r.save(sampleData());
    const loaded = await repo().load();
    expect(loaded.problem).toBeNull();
    expect(loaded.data?.history[0]?.lifts[0]?.sets).toEqual([5, 5, 5, 4, null]);
    expect(loaded.data?.savedAt).toBeGreaterThan(0);
  });

  it('saves what loading will read back (canonical data)', async () => {
    const d = sampleData();
    const squat = d.lifts[0];
    if (squat) squat.weight = 1e9;
    await repo().save(d);
    expect((await repo().load()).data?.lifts[0]?.weight).toBe(LIMITS.weight.max);
  });

  it('caps a far-future save time instead of carrying it forward', async () => {
    const r = repo();
    await r.save({ ...sampleData(), savedAt: 1e300 });
    await r.save(sampleData());
    const loaded = await repo().load();
    expect(loaded.data?.savedAt).toBe(LIMITS.time);
  });

  it('loads the newer copy when the app closed between the two writes', async () => {
    const r = repo();
    await r.save(sampleData());
    const newer = { ...sampleData(), savedAt: Date.now() + 60_000 };
    newer.history = [];
    local.setItem(STORAGE_KEYS.mirror, JSON.stringify(newer));
    expect((await repo().load()).data?.history).toEqual([]);
  });
});

describe('recovery', () => {
  it('uses the second copy when the database is empty', async () => {
    await repo().save(sampleData());
    const loaded = await new Repository(new IDBFactory(), local).load();
    expect(loaded.data?.history).toHaveLength(1);
  });

  it('uses the second copy when the main copy is damaged, and keeps the damaged one once', async () => {
    await repo().save(sampleData());
    await writePrimary(idb, { junk: true });
    const loaded = await repo().load();
    expect(loaded.data?.history).toHaveLength(1);
    expect(loaded.problem).toMatch(/second copy/);
    await repo().load();
    expect(await readMainKeys(idb)).toEqual([STORAGE_KEYS.dataKey, STORAGE_KEYS.primaryDamaged]);
  });

  it('falls back to the newest daily backup when both copies are damaged', async () => {
    const r = repo();
    await r.save(sampleData());
    await r.makeDailyBackup(sampleData(), Date.UTC(2026, 10, 20));
    await writePrimary(idb, 'garbage');
    local.setItem(STORAGE_KEYS.mirror, '{ not json');
    const loaded = await repo().load();
    expect(loaded.data?.history).toHaveLength(1);
    expect(loaded.problem).toMatch(/automatic backup/);
    expect(local.getItem(STORAGE_KEYS.mirrorDamaged)).toBe('{ not json');
  });

  it('says so when nothing can be recovered', async () => {
    local.setItem(STORAGE_KEYS.mirror, '{ not json');
    const loaded = await repo().load();
    expect(loaded.data).toBeNull();
    expect(loaded.problem).toMatch(/no automatic backup/);
  });
});

describe('a main copy that cannot be read', () => {
  /** Yesterday's backup, today's data in the main copy, and no second copy (it was too big). */
  async function setUp(): Promise<void> {
    local.quota = 0;
    const r = repo();
    const old = sampleData();
    old.program.name = 'Yesterday';
    await r.save(old);
    await r.makeDailyBackup(old, NOW - DAY);
    const latest = sampleData();
    latest.program.name = 'Today';
    await r.save(latest);
  }

  it('reads it on a fresh connection when the old one was closed', async () => {
    await setUp();
    const r = repo();
    await dropConnection(r);
    expect(await r.load()).toMatchObject({ data: { program: { name: 'Today' } }, problem: null });
  });

  it('never replaces it with an older backup', async () => {
    await setUp();
    const r = repo();
    await breakMainReads(r);
    const loaded = await r.load();
    expect(loaded.readOnly).toBe(true);
    expect(loaded.problem).toMatch(/couldn't open your saved data/);
    expect(loaded.data?.program.name).toBe('Yesterday'); // shown meanwhile, never saved
    expect(await primaryName()).toBe('Today');
  });

  it('opens the store without saving anything, then loads normally next time', async () => {
    await setUp();
    const r = repo();
    await breakMainReads(r);
    const store = await Store.open(r, () => NOW);
    expect(store.notice?.level).toBe('error');
    store.setProgramName('Changed');
    await store.flush();
    expect(await primaryName()).toBe('Today');
    const next = await Store.open(repo(), () => NOW);
    expect(next.data.program.name).toBe('Today');
    expect(next.notice).toBeNull();
  });
});

describe('saving through a dropped connection', () => {
  it('reopens the database and saves the main copy', async () => {
    local.quota = 0;
    const r = repo();
    await r.save(sampleData());
    await dropConnection(r);
    const changed = sampleData();
    changed.program.name = 'After';
    await r.save(changed);
    expect(await primaryName()).toBe('After');
  });

  it('does not fail when the second copy was written', async () => {
    const r = new Repository(idb, local);
    await r.save(sampleData());
    const inner = r as unknown as Internals;
    inner.db = async () =>
      ({
        transaction: () => {
          throw new DOMException('lost', 'InvalidStateError');
        },
        close: () => undefined,
      }) as unknown as IDBDatabase;
    const changed = sampleData();
    changed.program.name = 'Mirror only';
    await expect(r.save(changed)).resolves.toBeUndefined();
    expect((await repo().load()).data?.program.name).toBe('Mirror only');
  });
});

describe('limited storage', () => {
  it('still saves when the second copy is full', async () => {
    local.quota = 10;
    await repo().save(sampleData());
    expect((await repo().load()).data?.history).toHaveLength(1);
  });

  it('works with only the second copy when IndexedDB is unavailable', async () => {
    const r = new Repository(unavailableIDB(), local);
    expect(await r.available()).toBe(false);
    await r.save(sampleData());
    expect((await new Repository(unavailableIDB(), local).load()).data?.history).toHaveLength(1);
    expect(await r.saveRestorePoint(sampleData())).toBe(false);
    expect(await r.listBackups()).toEqual([]);
  });

  it('fails loudly only when nothing can be stored', async () => {
    local.broken = true;
    await expect(new Repository(unavailableIDB(), local).save(sampleData())).rejects.toThrow(/not letting Fivefold store data/);
    await expect(new Repository(unavailableIDB(), undefined).save(sampleData())).rejects.toThrow();
  });
});

describe('backups', () => {
  it('keeps one daily backup per day, the newest 14', async () => {
    const r = repo();
    await r.makeDailyBackup(sampleData(), Date.UTC(2026, 9, 1, 8));
    await r.makeDailyBackup(sampleData(), Date.UTC(2026, 9, 1, 9));
    expect(await r.listBackups()).toHaveLength(1);
    for (let day = 2; day <= 20; day++) await r.makeDailyBackup(sampleData(), Date.UTC(2026, 9, day, 12));
    const list = await r.listBackups();
    expect(list).toHaveLength(MAX_DAILY_BACKUPS);
    expect(list[0]?.savedAt).toBeGreaterThan(list.at(-1)?.savedAt ?? 0);
    expect(list[0]?.workouts).toBe(1);
  });

  it('keeps the newest five restore points', async () => {
    const r = repo();
    for (let i = 0; i < 8; i++) await r.saveRestorePoint(sampleData(), 1000 + i);
    const list = await r.listBackups();
    expect(list).toHaveLength(MAX_RESTORE_POINTS);
    expect(list.map((b) => b.savedAt)).toEqual([1007, 1006, 1005, 1004, 1003]);
  });

  it('reads a backup back, and returns null for unknown keys', async () => {
    const r = repo();
    await r.saveRestorePoint(sampleData(), 5000);
    const [first] = await r.listBackups();
    expect((await r.readBackup(first?.key ?? ''))?.history).toHaveLength(1);
    expect(await r.readBackup('nope')).toBeNull();
  });
});
