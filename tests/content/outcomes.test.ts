import { describe, expect, it } from 'vitest';
import { describeOutcome, previewOutcome } from '../../src/content/outcomes';
import type { LiftOutcome, Outcome } from '../../src/domain/types';

const squat = (outcome: Outcome): LiftOutcome => ({ liftId: 'l1', name: 'Squat', outcome });
const deload = { kind: 'deloaded', from: 62.5, to: 55, after: 3, deloads: 1, increment: 2.5, step: 2.5 } as const;

describe('describeOutcome', () => {
  it('says what happens next in plain language', () => {
    expect(describeOutcome(squat({ kind: 'increased', from: 60, to: 62.5 }), 'kg')).toBe('Squat: 60 → 62.5 kg next time.');
    expect(describeOutcome(squat({ kind: 'held', weight: 60, remaining: 1 }), 'kg')).toBe(
      'Squat: done at 60 kg. 1 more good workout before it goes up.',
    );
    expect(describeOutcome(squat({ kind: 'missed', weight: 60, streak: 2, limit: 3 }), 'kg')).toBe(
      'Squat: 60 kg again next time (miss 2 of 3 before it drops).',
    );
    expect(describeOutcome(squat({ kind: 'skipped' }), 'kg')).toBe('Squat: skipped, no change.');
    expect(describeOutcome({ liftId: '', name: '', outcome: { kind: 'note', text: 'Old text' } }, 'kg')).toBe('Old text');
  });

  it('adds a tip to deloads that depends on the history', () => {
    expect(describeOutcome(squat(deload), 'kg')).toMatch(/drops 62\.5 → 55 kg.*rest the full 5 minutes/);
    expect(describeOutcome(squat({ ...deload, increment: 5 }), 'kg')).toMatch(/adding 2\.5 kg at a time instead of 5 kg/);
    expect(describeOutcome(squat({ ...deload, deloads: 2 }), 'kg')).toMatch(/stalled more than once/);
  });
});

describe('previewOutcome', () => {
  it('explains what finishing early will do', () => {
    expect(previewOutcome(squat({ kind: 'skipped' }), 5, 'kg')).toBe(
      "Squat: nothing logged, so it's skipped and stays at its weight.",
    );
    expect(previewOutcome(squat({ kind: 'missed', weight: 60, streak: 1, limit: 3 }), 2, 'kg')).toBe(
      'Squat: 2 sets not logged, so it counts as a miss. It stays at 60 kg (miss 1 of 3).',
    );
    expect(previewOutcome(squat(deload), 1, 'kg')).toBe(
      "Squat: 1 set not logged, so it counts as a miss. That's 3 misses in a row, so it drops to 55 kg.",
    );
  });
});
