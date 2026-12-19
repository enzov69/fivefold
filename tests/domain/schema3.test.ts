import { describe, expect, it } from 'vitest';
import { parseBackup } from '../../src/data/backupFile';
import { CURRENT_SCHEMA } from '../../src/domain/types';
import { validateData } from '../../src/domain/validate';
import { roundTrip, sampleData } from '../helpers/builders';

// biome-ignore lint/suspicious/noExplicitAny: tests poke at raw JSON
type Loose = Record<string, any>;

const raw = (): Loose => roundTrip(sampleData()) as unknown as Loose;

describe('format 3: per-set weights and last-set times', () => {
  it('is the current format', () => {
    expect(CURRENT_SCHEMA).toBe(3);
  });

  it('reads format 2 data unchanged apart from the version', () => {
    const v2 = raw();
    v2.schemaVersion = 2;
    v2.active = { ...v2.history[0], id: 'open', finishedAt: null, rest: { kind: 'work', startedAt: 5, duration: 180 } };
    const v = validateData(roundTrip(v2));
    expect(v).toEqual({ ...v2, schemaVersion: CURRENT_SCHEMA });
    expect(v.history[0]?.lifts[0]).not.toHaveProperty('setWeights');
    expect(v.history[0]).not.toHaveProperty('lastSetAt');
  });

  it('reads a format 2 backup file', () => {
    const v2 = raw();
    v2.schemaVersion = 2;
    const text = JSON.stringify({ format: 'fivefold-backup', exportedAt: 1, data: v2 });
    expect(parseBackup(text).history).toEqual(v2.history);
  });

  it('keeps per-set weights and last-set times through a round trip', () => {
    const d = sampleData();
    const entry = d.history[0]?.lifts[0];
    const session = d.history[0];
    if (!entry || !session) throw new Error('sample changed');
    entry.setWeights = [null, null, null, 50, null];
    session.lastSetAt = session.startedAt + 1000;
    expect(validateData(roundTrip(d))).toEqual(d);
  });

  it('tidies untrusted per-set weights', () => {
    const d = raw();
    d.history[0].lifts[0].setWeights = [60, 'x', -5, 1e9, 50, 70, 80];
    expect(() => validateData(d)).toThrow(/set weight/);
    d.history[0].lifts[0].setWeights = [60, null, -5, 1e9, 50, 70, 80];
    // Matches the work weight → null; clamped into range; trimmed to the number of sets.
    expect(validateData(d).history[0]?.lifts[0]?.setWeights).toEqual([null, null, 0, 5000, 50]);
    d.history[0].lifts[0].setWeights = [60, null];
    expect(validateData(d).history[0]?.lifts[0]).not.toHaveProperty('setWeights');
    d.history[0].lifts[0].setWeights = 'nope';
    expect(() => validateData(d)).toThrow(/not a list/);
  });

  it('keeps reps logged above the target', () => {
    const d = raw();
    d.history[0].lifts[0].sets = [8, 12, 5, 5, 5];
    expect(validateData(d).history[0]?.lifts[0]?.sets).toEqual([8, 12, 5, 5, 5]);
  });
});
