/**
 * Coaching content: form cues, safety notes and exercise suggestions. Keyed by the
 * default exercise names; a renamed exercise keeps the cues copied into it at creation.
 */

import type { WarmupStyle } from '../domain/types';

export const WARMUP_LABELS: Readonly<Record<WarmupStyle, string>> = {
  emptyBar: 'Start with the empty bar',
  fromFloor: 'Start at floor height',
  none: 'No warmup',
};

export const CUES: Readonly<Record<string, readonly string[]>> = {
  Squat: [
    'Rest the bar on your upper back, below the bony bump at the base of your neck.',
    'Feet about shoulder-width, toes turned out roughly 30°.',
    'Take a big breath and brace your stomach before each rep.',
    'Sit down between your heels, pushing your knees out over your toes.',
    'Go until your hip crease is just below the top of your knees.',
    'Drive up through your whole foot, chest and hips rising together.',
  ],
  'Bench Press': [
    'Lie with your eyes under the bar and squeeze your shoulder blades together.',
    'Grip a little wider than your shoulders, wrists stacked over elbows.',
    'Feet flat on the floor, slight arch, hips stay on the bench.',
    'Lower the bar to mid-chest with elbows about 45° from your sides.',
    'Press up and slightly back so the bar ends over your shoulders.',
  ],
  'Barbell Row': [
    'Start with the bar on the floor over the middle of your feet.',
    'Hinge until your back is close to flat; grip just outside your knees.',
    'Pull the bar into your upper stomach, driving elbows back.',
    'Return the bar to the floor between every rep.',
    "Keep your back flat and don't heave with your legs.",
  ],
  'Overhead Press': [
    'Bar on your front shoulders, grip just outside shoulder-width.',
    'Squeeze your glutes and brace your stomach.',
    'Press straight up, tipping your head back to clear your chin.',
    'Once the bar passes your forehead, push your head forward under it.',
    'Finish with arms locked and the bar over the middle of your feet.',
  ],
  Deadlift: [
    'Bar over the middle of your feet, about an inch from your shins.',
    'Grip just outside your legs and bend your knees until your shins touch the bar.',
    'Chest up, back flat, big breath held.',
    'Push the floor away, keeping the bar against your legs.',
    'Stand tall with hips and knees locked, then lower with control.',
  ],
};

export const SAFETY: Readonly<Record<string, readonly string[]>> = {
  Squat: [
    'Squat inside a power rack with the safety pins set just below your lowest position.',
    "If a rep won't go up, sit down and back onto the pins and climb out from under the bar.",
    'Practise that bail with a light weight before you need it.',
  ],
  'Bench Press': [
    'Bench inside a rack with the safety pins just below your chest at the bottom.',
    'Wrap your thumbs around the bar; never use a thumbless grip.',
    'No rack? Leave the collars off so you can tilt the plates off one side if you get stuck.',
  ],
  'Overhead Press': ['If a rep stalls, bring the bar back down to your shoulders under control, then rack it.'],
  Deadlift: ["A failed deadlift simply stays on the floor. Don't round your back to force it up."],
  'Barbell Row': ["If you can't keep your back flat, end the set; the bar only has a few inches to drop."],
};

/** Suggestions when adding an exercise. */
export const CATALOG = [
  'Front Squat',
  'Romanian Deadlift',
  'Sumo Deadlift',
  'Incline Bench Press',
  'Close-Grip Bench Press',
  'Pendlay Row',
  'Power Clean',
  'Good Morning',
  'Hip Thrust',
  'Barbell Curl',
  'Skull Crusher',
  'Chin-up',
  'Pull-up',
  'Dip',
  'Bulgarian Split Squat',
  'Lunge',
];

/** Exercises done without a barbell; adding one starts the bar and weight at 0. */
export const BODYWEIGHT_EXERCISES: readonly string[] = ['chin-up', 'pull-up', 'dip', 'push-up'];

export function isBodyweightExercise(name: string): boolean {
  const n = name.trim().toLowerCase().replace(/s$/, '');
  return BODYWEIGHT_EXERCISES.includes(n);
}

/** Exercises summed in the "big three" total on Progress. */
export const BIG_THREE: readonly string[] = ['Squat', 'Bench Press', 'Deadlift'];
