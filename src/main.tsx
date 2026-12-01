import { render } from 'preact';
import './styles.css';
import { Storage } from './storage';
import { Store } from './store';
import { App, type UpdateSignal } from './ui/app';

function serviceWorkerUpdates(): UpdateSignal {
  const listeners = new Set<() => void>();
  let waiting: ServiceWorker | null = null;
  let applying = false;
  const announce = (w: ServiceWorker) => {
    waiting = w;
    for (const fn of listeners) fn();
  };

  if ('serviceWorker' in navigator && import.meta.env.PROD && window.isSecureContext) {
    {
      // Reload only when the person asked for the new version, not when the first one installs.
      let reloading = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (reloading || !applying) return;
        reloading = true;
        location.reload();
      });
      const register = () => {
        navigator.serviceWorker.register('./sw.js', { scope: './' }).then((reg) => {
          const watch = (w: ServiceWorker | null) => {
            if (!w) return;
            w.addEventListener('statechange', () => {
              if (w.state === 'installed' && navigator.serviceWorker.controller) announce(w);
            });
          };
          if (reg.waiting && navigator.serviceWorker.controller) announce(reg.waiting);
          watch(reg.installing);
          reg.addEventListener('updatefound', () => watch(reg.installing));
          // Check for a new version whenever the app comes back to the front.
          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') void reg.update().catch(() => undefined);
          });
        }).catch(() => undefined);
      };
      if (document.readyState === 'complete') register();
      else window.addEventListener('load', register);
    }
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

async function start() {
  const root = document.getElementById('app')!;
  try {
    const storage = new Storage();
    const store = await Store.open(storage);
    // iOS can close the app between sets; reopen straight into the workout.
    if (store.data.active) store.workoutOpen = true;
    void storage.requestPersistence();
    const update = serviceWorkerUpdates();
    root.textContent = '';
    render(<App store={store} update={update} />, root);
  } catch (err) {
    root.innerHTML = '';
    const p = document.createElement('p');
    p.className = 'empty';
    p.textContent = `Fivefold couldn't open its storage (${err instanceof Error ? err.message : 'unknown error'}). ` +
      'If you are in Private Browsing, open it in a normal Safari window or from the Home Screen.';
    root.append(p);
  }
}

void start();
