import type { SessionLift, WeightUnit } from '../../../domain/types';
import { formatWeight } from '../../../lib/format';
import { Icon, type IconName } from '../../components/Icon';
import { useEscape } from '../../hooks/useEscape';

export type ExerciseAction = 'replace' | 'skip' | 'unskip' | 'details';

/** An action sheet for one exercise in the open workout: replace it, skip it, or open its settings. */
export function ExerciseMenu({
  entry,
  unit,
  onPick,
  onClose,
}: {
  entry: SessionLift;
  unit: WeightUnit;
  onPick: (action: ExerciseAction) => void;
  onClose: () => void;
}) {
  useEscape(onClose);
  const logged = entry.sets.some((r) => r !== null);
  const item = (action: ExerciseAction, icon: IconName, label: string, sub?: string) => (
    <button type="button" class="sheet-item" onClick={() => onPick(action)}>
      <Icon name={icon} size={20} />
      <span class="grow">
        {label}
        {sub && <span class="row-sub">{sub}</span>}
      </span>
    </button>
  );
  return (
    <div
      class="backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div class="action-sheet" role="dialog" aria-modal="true" aria-labelledby="exercise-menu-title">
        <div class="sheet-group">
          <div class="sheet-head">
            <h2 id="exercise-menu-title">{entry.name}</h2>
            <p class="tiny muted">
              {entry.sets.length}×{entry.targetReps} {entry.weight > 0 ? formatWeight(entry.weight, unit) : 'bodyweight'}
            </p>
          </div>
          {item('replace', 'swap', 'Replace exercise…', 'Swap in a different exercise')}
          {entry.skipped
            ? item('unskip', 'undo', "Don't skip", 'Bring it back into today’s workout')
            : item(
                'skip',
                'skip',
                'Skip today',
                logged ? 'Logged sets are set aside; the weight stays' : 'No progress or miss counted; the weight stays',
              )}
          {item('details', 'gear', 'Weight and settings')}
        </div>
        <button type="button" class="sheet-cancel" onClick={onClose} autoFocus>
          Cancel
        </button>
      </div>
    </div>
  );
}
