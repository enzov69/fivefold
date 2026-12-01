import { describe, expect, it } from 'vitest';
import { defaultData } from '../../src/domain/defaults';
import { LIMITS } from '../../src/domain/limits';
import { CURRENT_SCHEMA } from '../../src/domain/types';
import { ValidationError, validateData } from '../../src/domain/validate';
import { aSession, roundTrip, sampleData } from '../helpers/builders';

// biome-ignore lint/suspicious/noExplicitAny: tests poke at raw JSON
type Loose = Record<string, any>;

const raw = (): Loose => roundTrip(sampleData()) as unknown as Loose;

describe('validateData', () => {
  it('accepts its own data unchanged', () => {
    const d = sampleData();
    expect(validateData(roundTrip(d))).toEqual(d);
  });

  it('rejects newer formats and garbage with readable errors', () => {
    expect(() => validateData({ ...raw(), schemaVersion: CURRENT_SCHEMA + 1 })).toThrow(/newer version/);
    for (const bad of [null, 42, 'x', [], {}, { schemaVersion: 1 }]) expect(() => validateData(bad)).toThrow(ValidationError);
    const noWorkouts = raw();
    noWorkouts.program.workouts = [];
    expect(() => validateData(noWorkouts)).toThrow(/no workouts/);
  });

  it('rejects non-numbers but clamps out-of-range numbers', () => {
    const d = raw();
    d.lifts[0].weight = 'heavy';
    expect(() => validateData(d)).toThrow(/weight/);
    d.lifts[0].weight = 1e99;
    d.lifts[0].sets = 51;
    d.bodyWeights[0].weight = 9000;
    d.savedAt = 1e300;
    const v = validateData(d);
    expect(v.lifts[0]?.weight).toBe(LIMITS.weight.max);
    expect(v.lifts[0]?.sets).toBe(LIMITS.sets.max);
    expect(v.bodyWeights[0]?.weight).toBe(LIMITS.bodyWeight.max);
    expect(v.savedAt).toBe(LIMITS.time);
  });

  it('drops unknown fields, references to missing exercises and duplicate records', () => {
    const d = raw();
    d.program.workouts[0].liftIds.push('ghost');
    d.evil = { polluted: true };
    d.lifts[0].extra = '<script>';
    d.lifts.push({ ...d.lifts[0], name: 'Duplicate' });
    d.history.push({ ...d.history[0], note: 'duplicate' });
    const v = validateData(d) as unknown as Loose;
    expect(v.program.workouts[0].liftIds).not.toContain('ghost');
    expect(v.evil).toBeUndefined();
    expect(v.lifts[0].extra).toBeUndefined();
    expect(v.lifts.filter((l: Loose) => l.id === d.lifts[0].id)).toHaveLength(1);
    expect(v.history).toHaveLength(1);
  });

  it('is not fooled by __proto__ keys', () => {
    const v = validateData(JSON.parse(JSON.stringify(raw()).replace('"lifts":', '"__proto__":{"polluted":true},"lifts":')));
    expect(v.lifts.length).toBeGreaterThan(0);
    expect(({} as Loose).polluted).toBeUndefined();
  });

  it('trims very long text and long lists', () => {
    const d = raw();
    d.history[0].note = 'x'.repeat(100_000);
    d.lifts[0].cues = Array.from({ length: 100 }, (_, i) => `cue ${i}`);
    const v = validateData(d);
    expect(v.history[0]?.note.length).toBe(LIMITS.textLength);
    expect(v.lifts[0]?.cues).toHaveLength(LIMITS.cues);
  });

  it('sorts history and training days', () => {
    const d = raw();
    d.history.push(roundTrip(aSession({ id: 'early', startedAt: 5 })));
    d.program.trainingDays = [5, 1, 3, 3];
    const v = validateData(d);
    expect(v.history[0]?.id).toBe('early');
    expect(v.program.trainingDays).toEqual([1, 3, 5]);
  });

  it('reads version 1 files (rest labels and text results)', () => {
    const d = raw();
    d.schemaVersion = 1;
    d.history[0].outcome = ['Squat: 60 kg again next time.'];
    d.active = { ...d.history[0], id: 'active', rest: { startedAt: 1000, duration: 300, label: 'Longer rest' } };
    const v = validateData(d);
    expect(v.schemaVersion).toBe(CURRENT_SCHEMA);
    expect(v.history[0]?.outcome).toEqual([
      { liftId: '', name: '', outcome: { kind: 'note', text: 'Squat: 60 kg again next time.' } },
    ]);
    expect(v.active?.rest).toEqual({ kind: 'miss', startedAt: 1000, duration: 300 });
  });

  it('keeps defaults for settings missing from older files', () => {
    const d = raw();
    delete d.settings.restWarmup;
    delete d.settings.plates;
    const v = validateData(d);
    expect(v.settings.restWarmup).toBe(defaultData().settings.restWarmup);
    expect(v.settings.plates).toEqual(defaultData().settings.plates);
  });
});
