/**
 * Registers the offline service worker and tells the UI when a new version is waiting.
 * The page reloads only when the person chooses to update, never by surprise mid-workout.
 */

export interface UpdateSignal {
  /** Calls `fn` once an update is ready (at once if it already is). Returns an unsubscribe function. */
  listen: (fn: () => void) => () => void;
  /** Switches to the waiting version and reloads. */
  apply: () => void;
}

export function serviceWorkerUpdates(enabled: boolean): UpdateSignal {
  const listeners = new Set<() => void>();
  let waiting: ServiceWorker | null = null;
  let applying = false;

  const announce = (worker: ServiceWorker) => {
    waiting = worker;
    for (const fn of listeners) fn();
  };

  if (enabled && 'serviceWorker' in navigator && window.isSecureContext) {
    const sw = navigator.serviceWorker;
    let reloading = false;
    sw.addEventListener('controllerchange', () => {
      if (reloading || !applying) return;
      reloading = true;
      location.reload();
    });

    const register = async () => {
      try {
        const reg = await sw.register('./sw.js', { scope: './' });
        const watch = (worker: ServiceWorker | null) => {
          worker?.addEventListener('statechange', () => {
            if (worker.state === 'installed' && sw.controller) announce(worker);
          });
        };
        if (reg.waiting && sw.controller) announce(reg.waiting);
        watch(reg.installing);
        reg.addEventListener('updatefound', () => watch(reg.installing));
        // Check for a new version whenever the app comes back to the front.
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') void reg.update().catch(() => undefined);
        });
      } catch {
        // Offline support is an enhancement; the app works without it.
      }
    };
    if (document.readyState === 'complete') void register();
    else window.addEventListener('load', () => void register(), { once: true });
  }

  return {
    listen: (fn) => {
      listeners.add(fn);
      if (waiting) fn();
      return () => listeners.delete(fn);
    },
    apply: () => {
      applying = true;
      if (waiting) waiting.postMessage('skip-waiting');
      else location.reload();
    },
  };
}
