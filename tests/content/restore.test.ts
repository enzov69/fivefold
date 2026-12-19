import { expect, it } from 'vitest';
import { openWorkoutWarning } from '../../src/content/restore';
import { anEntry, aSession } from '../helpers/builders';

it('warns that restoring discards an open workout, and says nothing otherwise', () => {
  expect(openWorkoutWarning(null)).toBe('');
  const open = aSession({ workoutName: 'Workout A', finishedAt: null, lifts: [anEntry([5, 5, null, null, null])] });
  expect(openWorkoutWarning(open)).toBe(' The workout you have open (Workout A, 2 sets logged) will be discarded.');
  expect(openWorkoutWarning({ ...open, lifts: [] })).toBe(' The workout you have open (Workout A) will be discarded.');
});
