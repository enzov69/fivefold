import { describeOutcome } from '../../../content/outcomes';
import type { Session, WeightUnit } from '../../../domain/types';
import { Icon } from '../../components/Icon';

export function Summary({ session, unit, onDone }: { session: Session; unit: WeightUnit; onDone: () => void }) {
  return (
    <div class="screen modal layer-workout" role="dialog" aria-modal="true" aria-labelledby="summary-title">
      <div class="screen-body summary-body">
        <Icon name="check" size={56} class="accent-text" />
        <h1 class="large-title" id="summary-title">
          Workout saved
        </h1>
        <ul class="summary">
          {(session.outcome ?? []).map((o) => (
            <li key={o.liftId || o.name}>{describeOutcome(o, unit)}</li>
          ))}
        </ul>
        <button type="button" class="btn primary block" onClick={onDone} autoFocus>
          Done
        </button>
      </div>
    </div>
  );
}
