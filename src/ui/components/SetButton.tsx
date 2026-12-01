import { useLongPress } from '../hooks/useLongPress';

interface SetButtonProps {
  reps: number | null;
  target: number;
  /** Spoken description, e.g. "Squat set 2 of 5". */
  label: string;
  onTap: () => void;
  onLongPress?: () => void;
  small?: boolean;
  /** What an unlogged set shows: the target (during a workout) or a dash (in history). */
  emptyText?: 'target' | 'dash';
}

function stateOf(reps: number | null, target: number): string {
  if (reps === null) return 'unlogged';
  if (reps >= target) return 'full';
  return reps > 0 ? 'partial' : 'zero';
}

/** One set: tap to log it, tap again to take off a rep; long-press to pick reps. */
export function SetButton({ reps, target, label, onTap, onLongPress, small, emptyText = 'target' }: SetButtonProps) {
  const press = useLongPress(onTap, onLongPress);
  const status = reps === null ? 'not logged' : `${reps} of ${target} reps`;
  return (
    <button
      type="button"
      class={`set-btn ${stateOf(reps, target)}${small ? ' small' : ''}`}
      aria-label={`${label}: ${status}`}
      {...press}
    >
      {reps ?? (emptyText === 'dash' ? '–' : target)}
    </button>
  );
}
