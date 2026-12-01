import { useStore } from '../../../app/context';
import type { RestKind, RestState } from '../../../domain/types';
import { mmss } from '../../../lib/format';
import { Icon } from '../../components/Icon';
import { restTiming } from '../../hooks/useRestAlerts';
import { useTicker } from '../../hooks/useTicker';

export const REST_LABELS: Readonly<Record<RestKind, string>> = {
  work: 'Rest',
  miss: 'Longer rest after a missed set',
  warmup: 'Warmup rest',
};

const TICK_MS = 250;
/** How long the timer stays highlighted after an alert. */
const FLASH_SECONDS = 1.8;
const EXTEND_SECONDS = 30;

/** The rest timer in the workout footer: a large countdown, then how long you've been over. */
export function RestBar({ rest }: { rest: RestState }) {
  const store = useStore();
  useTicker(TICK_MS);
  const t = restTiming(rest, store.now());
  const flash = t.sinceAlert !== null && t.sinceAlert < FLASH_SECONDS;
  const progress = Math.min(100, (t.elapsed / Math.max(1, rest.duration)) * 100);
  return (
    <div class={`rest${t.over ? ' over' : ''}${flash ? ' flash' : ''}`} role="timer" aria-live="off">
      <div class="rest-main">
        <div class="rest-clock">
          <span class="clock">{t.over ? `+${mmss(t.elapsed - rest.duration)}` : mmss(Math.ceil(t.remaining))}</span>
          <span class="rest-caption">{t.over ? 'Rest done. Next set!' : 'left'}</span>
        </div>
        <button
          type="button"
          class="btn pill"
          onClick={() => store.extendRest(EXTEND_SECONDS)}
          aria-label="Add 30 seconds of rest"
        >
          +30s
        </button>
        <button type="button" class="icon-btn muted" onClick={() => store.stopRest()} aria-label="Stop rest timer">
          <Icon name="close" size={18} />
        </button>
      </div>
      <div class="rest-meta">
        {REST_LABELS[rest.kind]} {mmss(rest.duration)} · {mmss(t.elapsed)} elapsed
      </div>
      <div class="progress" aria-hidden="true">
        <div style={{ width: `${progress}%` }} />
      </div>
    </div>
  );
}

/** A compact rest timer shown when the workout screen is out of view. */
export function RestPill({ rest, onOpen, label = 'Back to workout' }: { rest: RestState; onOpen: () => void; label?: string }) {
  const store = useStore();
  useTicker(TICK_MS);
  const t = restTiming(rest, store.now());
  const flash = t.sinceAlert !== null && t.sinceAlert < FLASH_SECONDS;
  return (
    <button type="button" class={`rest-pill${t.over ? ' over' : ''}${flash ? ' flash' : ''}`} onClick={onOpen}>
      <Icon name="timer" size={18} />
      <span class="num">
        {t.over ? `Rest done +${mmss(t.elapsed - rest.duration)}` : `Rest ${mmss(Math.ceil(t.remaining))} left`}
      </span>
      <span class="rest-pill-action">{label} ›</span>
    </button>
  );
}
