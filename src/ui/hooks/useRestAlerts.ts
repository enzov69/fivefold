import { useContext, useEffect, useRef } from 'preact/hooks';
import { StoreContext } from '../../app/context';
import type { RestState } from '../../domain/types';
import { beep } from '../../platform/sound';

/** Rests at least this long get a "get ready" beep before they end (by default a minute before). */
export const READY_ALERT_MIN_REST = 120;
export const READY_ALERT_BEFORE_END = 60;

/** When the "get ready" beep is due, in seconds into the rest; null when there is none. */
export function readyAlertAt(duration: number, before: number = READY_ALERT_BEFORE_END): number | null {
  return before > 0 && duration >= READY_ALERT_MIN_REST && duration > before ? duration - before : null;
}

export interface RestTiming {
  elapsed: number;
  remaining: number;
  over: boolean;
  /** Seconds since the last alert (ready or done), or null if none has been due yet. */
  sinceAlert: number | null;
}

/** `readyBefore`: seconds before the end that the "get ready" alert is due (0 = none). */
export function restTiming(rest: RestState, now: number, readyBefore: number = READY_ALERT_BEFORE_END): RestTiming {
  const elapsed = Math.max(0, (now - rest.startedAt) / 1000);
  const remaining = rest.duration - elapsed;
  const readyAt = readyAlertAt(rest.duration, readyBefore);
  const lastAlertAt = remaining <= 0 ? rest.duration : readyAt !== null && elapsed >= readyAt ? readyAt : null;
  return { elapsed, remaining, over: remaining <= 0, sinceAlert: lastAlertAt === null ? null : elapsed - lastAlertAt };
}

/**
 * Plays the rest timer's beeps. Lives at the top of the app so alerts keep coming
 * whichever screen is showing. Alerts already due when a rest is first seen (for
 * example after reopening the app) are not replayed. The "get ready" beep's timing comes
 * from `readyBefore`, else from Settings.
 */
export function useRestAlerts(rest: RestState | null, sounds: boolean, now: number, readyBefore?: number): void {
  const store = useContext(StoreContext);
  const before = readyBefore ?? store?.data.settings.restReminder ?? READY_ALERT_BEFORE_END;
  const fired = useRef<{ key: string; ready: boolean; done: boolean } | null>(null);
  useEffect(() => {
    if (!rest) {
      fired.current = null;
      return;
    }
    const key = `${rest.startedAt}:${rest.duration}`;
    const t = restTiming(rest, now, before);
    const readyAt = readyAlertAt(rest.duration, before);
    const readyDue = readyAt !== null && t.elapsed >= readyAt;
    const previous = fired.current;
    let f = previous;
    if (f === null || f.key !== key) {
      if (previous?.key.startsWith(`${rest.startedAt}:`)) {
        // Same rest, new length (+30s or a corrected set): re-arm alerts that are no longer due.
        f = { key, ready: readyDue && previous.ready, done: t.over && previous.done };
        fired.current = f;
      } else {
        // A new rest: anything already due counts as played.
        fired.current = { key, ready: readyDue, done: t.over };
        return;
      }
    }
    if (!f.ready && readyDue && !t.over) {
      f.ready = true;
      if (sounds) beep('ready');
    }
    if (!f.done && t.over) {
      f.done = true;
      f.ready = true;
      if (sounds) beep('done');
    }
  });
}
