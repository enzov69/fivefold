import { useMemo, useState } from 'preact/hooks';
import { useStore } from '../../../app/context';
import { describeOutcome } from '../../../content/outcomes';
import { CHANGE_LABEL, describeChange, describeRecord, formatVolume, summaryText } from '../../../content/summary';
import { summarizeWorkout } from '../../../domain/stats';
import type { Session, WeightUnit } from '../../../domain/types';
import { formatDuration, longDay } from '../../../lib/format';
import { shareText } from '../../../platform/share';
import { Icon } from '../../components/Icon';

const SHARE_STATUS = {
  shared: null,
  cancelled: null,
  copied: 'Summary copied. Paste it wherever you like.',
  failed: "Couldn't share or copy the summary on this device.",
} as const;

export function Summary({ session, unit, onDone }: { session: Session; unit: WeightUnit; onDone: () => void }) {
  const store = useStore();
  const history = store.data.history;
  const summary = useMemo(() => summarizeWorkout(session, history), [session, history]);
  const [status, setStatus] = useState<string | null>(null);
  const records = new Map(summary.records.map((r) => [r.liftId, r]));
  const outcomes = new Map((session.outcome ?? []).map((o) => [o.liftId, o]));

  const share = async () => {
    setStatus(null);
    const result = await shareText(summaryText(session, summary, unit), `Fivefold workout #${summary.number}`);
    setStatus(SHARE_STATUS[result]);
  };

  return (
    <div class="screen modal layer-workout" role="dialog" aria-modal="true" aria-labelledby="summary-title">
      <div class="screen-body summary-body">
        <div class="summary-hero">
          <Icon name="check" size={56} class="accent-text" />
          <h1 class="large-title" id="summary-title">
            Workout saved
          </h1>
          <p class="summary-number">
            Workout #{summary.number} · {session.workoutName}
          </p>
          <p class="muted small">{longDay(session.startedAt)}</p>
        </div>

        <dl class="summary-stats">
          <div>
            <dt>Time</dt>
            <dd class="num">{formatDuration(summary.durationMs)}</dd>
          </div>
          <div>
            <dt>Sets</dt>
            <dd class="num">{summary.setsDone}</dd>
          </div>
          <div>
            <dt>Volume</dt>
            <dd class="num">{formatVolume(summary.volume, unit)}</dd>
          </div>
        </dl>

        <ul class="summary-lifts" aria-label="Next time">
          {summary.changes.map((c) => {
            const outcome = outcomes.get(c.liftId);
            const record = records.get(c.liftId);
            const explain =
              outcome && outcome.outcome.kind !== 'increased' && outcome.outcome.kind !== 'skipped'
                ? describeOutcome({ ...outcome, name: '' }, unit)
                : null;
            const chip = c.skipped ? 'Skipped' : CHANGE_LABEL[c.direction];
            return (
              <li key={c.liftId || c.name} class="summary-lift" aria-label={c.name}>
                <div class="summary-lift-head">
                  <span class="name">
                    {c.name}
                    {record && (
                      <span class="pr-star" role="img" aria-label="New personal record">
                        ★
                      </span>
                    )}
                  </span>
                  <span class={`change-chip ${c.skipped ? 'skipped' : c.direction}`}>{chip}</span>
                </div>
                <p class="summary-lift-weights num">{describeChange(c, unit)}</p>
                {explain && <p class="small muted">{explain}</p>}
              </li>
            );
          })}
        </ul>

        {summary.records.length > 0 && (
          <section class="summary-records" aria-label="New personal records">
            <h2 class="small">
              <span class="pr-star" aria-hidden="true">
                ★
              </span>{' '}
              New personal {summary.records.length === 1 ? 'record' : 'records'}
            </h2>
            <ul>
              {summary.records.map((r) => (
                <li key={r.liftId}>{describeRecord(r, unit)}</li>
              ))}
            </ul>
          </section>
        )}

        <div class="summary-actions">
          <button type="button" class="btn block" onClick={share}>
            <Icon name="share" size={20} /> Share
          </button>
          {status && (
            <p class="small muted center" role="status">
              {status}
            </p>
          )}
          <button type="button" class="btn primary block" onClick={onDone} autoFocus>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
