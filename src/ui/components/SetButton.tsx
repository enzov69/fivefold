import type { ComponentChildren } from 'preact';
import { useLongPress } from '../hooks/useLongPress';

interface SetButtonProps {
  reps: number | null;
  target: number;
  /** Spoken description, e.g. "Squat set 2 of 5". */
  label: string;
  onTap: () => void;
  onLongPress?: () => void;
  /** What an unlogged set shows: the target (during a workout) or a dash (in history). */
  emptyText?: 'target' | 'dash';
}

function stateOf(reps: number | null, target: number): string {
  if (reps === null) return 'unlogged';
  if (reps >= target) return 'full';
  return reps > 0 ? 'partial' : 'zero';
}

/** One set: tap to log it, tap again to take off a rep; long-press to pick reps. */
export function SetButton({ reps, target, label, onTap, onLongPress, emptyText = 'target' }: SetButtonProps) {
  const press = useLongPress(onTap, onLongPress);
  const status = reps === null ? 'not logged' : `${reps} of ${target} reps`;
  return (
    <button type="button" class={`set-btn ${stateOf(reps, target)}`} aria-label={`${label}: ${status}`} {...press}>
      {reps ?? (emptyText === 'dash' ? '–' : target)}
    </button>
  );
}

/** A lift's sets: five equal circles across the row, or a wrapping grid of the same size for more. */
export function SetRow({ count, children }: { count: number; children: ComponentChildren }) {
  return <div class={count > 5 ? 'set-row many' : 'set-row'}>{children}</div>;
}
