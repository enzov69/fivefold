import { useStore } from '../../../app/context';
import type { RestKind, RestState } from '../../../domain/types';
import { mmss } from '../../../lib/format';
import { Icon } from '../../components/Icon';
import { restTiming } from '../../hooks/useRestAlerts';
import { useTicker } from '../../hooks/useTicker';

/** Why this rest, in a few words (the dock has room for one short line). */
export const REST_LABELS: Readonly<Record<RestKind, string>> = {
  work: 'Rest',
  miss: 'Missed set',
  warmup: 'Warmup rest',
};

const TICK_MS = 250;
/** How long the timer stays highlighted after an alert. */
const FLASH_SECONDS = 1.8;
const EXTEND_SECONDS = 30;

/** The rest timer docked above the workout's footer buttons: one compact row, with progress along its top edge. */
export function RestBar({ rest }: { rest: RestState }) {
  const store = useStore();
  useTicker(TICK_MS);
  const t = restTiming(rest, store.now(), store.settings.restReminder);
  const flash = t.sinceAlert !== null && t.sinceAlert < FLASH_SECONDS;
  const progress = Math.min(100, (t.elapsed / Math.max(1, rest.duration)) * 100);
  return (
    <div class={`rest${t.over ? ' over' : ''}${flash ? ' flash' : ''}`} role="timer" aria-live="off">
      <div class="rest-progress" aria-hidden="true">
        <div style={{ width: `${progress}%` }} />
      </div>
      <span class="clock">{t.over ? `+${mmss(t.elapsed - rest.duration)}` : mmss(Math.ceil(t.remaining))}</span>
      <span class="rest-text">
        <span class="rest-reason">{t.over ? 'Rest done' : REST_LABELS[rest.kind]}</span>
        <span class="rest-target">
          {rest.kind === 'miss' ? 'Longer rest' : 'Total'} {mmss(rest.duration)}
        </span>
      </span>
      <button
        type="button"
        class="btn pill rest-add"
        onClick={() => store.extendRest(EXTEND_SECONDS)}
        aria-label="Add 30 seconds of rest"
      >
        +30s
      </button>
      <button type="button" class="icon-btn muted" onClick={() => store.stopRest()} aria-label="Stop rest timer">
        <Icon name="close" size={18} />
      </button>
    </div>
  );
}

/** A compact rest timer shown when the workout screen is out of view. */
export function RestPill({
  rest,
  onOpen,
  label = 'Back to workout',
  low = false,
}: {
  rest: RestState;
  onOpen: () => void;
  label?: string;
  /** Sit at the bottom edge, for screens without a tab bar. */
  low?: boolean;
}) {
  const store = useStore();
  useTicker(TICK_MS);
  const t = restTiming(rest, store.now(), store.settings.restReminder);
  const flash = t.sinceAlert !== null && t.sinceAlert < FLASH_SECONDS;
  return (
    <button
      type="button"
      class={`rest-pill${t.over ? ' over' : ''}${flash ? ' flash' : ''}${low ? ' low' : ''}`}
      onClick={onOpen}
    >
      <Icon name="timer" size={18} />
      <span class="num">
        {t.over ? `Rest done +${mmss(t.elapsed - rest.duration)}` : `Rest ${mmss(Math.ceil(t.remaining))} left`}
      </span>
      <span class="rest-pill-action">{label} ›</span>
    </button>
  );
}
