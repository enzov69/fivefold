import { describe, expect, it } from 'vitest';
import { describeChange, describeRecord, formatVolume, summaryText } from '../../src/content/summary';
import { summarizeWorkout } from '../../src/domain/stats';
import { anEntry, aSession, DAY, NOW } from '../helpers/builders';

describe('summary wording', () => {
  it('describes weight changes', () => {
    const base = { liftId: 'l1', name: 'Squat', skipped: false };
    expect(describeChange({ ...base, from: 60, to: 62.5, direction: 'up' }, 'kg')).toBe('60 → 62.5 kg');
    expect(describeChange({ ...base, from: 60, to: 60, direction: 'same' }, 'kg')).toBe('60 kg');
    expect(describeChange({ ...base, from: 60, to: 60, direction: 'same', skipped: true }, 'lb')).toBe('Not done · 60 lb');
  });

  it('describes records and volume', () => {
    expect(describeRecord({ liftId: 'l1', name: 'Squat', weight: 62.5, oneRepMax: 72.9 }, 'kg')).toBe(
      'Squat: heaviest full set 62.5 kg, best est. 1RM 73 kg',
    );
    expect(describeRecord({ liftId: 'l1', name: 'Squat', weight: null, oneRepMax: 80 }, 'kg')).toBe('Squat: best est. 1RM 80 kg');
    expect(formatVolume(1262.5, 'kg')).toMatch(/^1,?263 kg$/);
  });

  it('writes a plain-text summary to share', () => {
    const first = aSession({ id: 'a', startedAt: NOW - 3 * DAY, lifts: [anEntry([5, 5, 5, 5, 5])] });
    const second = aSession({
      id: 'b',
      workoutName: 'Workout B',
      startedAt: NOW - DAY,
      finishedAt: NOW - DAY + 45 * 60_000,
      lifts: [anEntry([5, 5, 5, 5, 5], { weight: 62.5 }), anEntry([5, 4, 5], { liftId: 'l2', name: 'Bench', weight: 40 })],
      outcome: [
        { liftId: 'l1', name: 'Squat', outcome: { kind: 'increased', from: 62.5, to: 65 } },
        { liftId: 'l2', name: 'Bench', outcome: { kind: 'missed', weight: 40, streak: 1, limit: 3 } },
      ],
    });
    const text = summaryText(second, summarizeWorkout(second, [first, second]), 'kg');
    expect(text.split('\n')).toEqual([
      expect.stringMatching(/^Fivefold · Workout #2 \(Workout B\) · /),
      '45m · 8 sets · 2,123 kg lifted',
      '',
      'Squat: 62.5 → 65 kg next time ★',
      'Bench: stays at 40 kg',
      '',
      '★ New personal records',
      '  Squat: heaviest full set 62.5 kg, best est. 1RM 73 kg',
    ]);
  });
});
