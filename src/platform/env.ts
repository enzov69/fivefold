/** What kind of device and launch mode the app is running in. */

/** True when running from the Home Screen rather than a Safari tab. */
export function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true;
}

export function isIOS(): boolean {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

/** localStorage, or undefined where the browser blocks it. */
export function localStore(): globalThis.Storage | undefined {
  try {
    return globalThis.localStorage;
  } catch {
    return undefined;
  }
}

/** A flag remembered on this device (not part of the app's data or backups). */
export function deviceFlag(key: string): { get: () => boolean; set: () => void } {
  return {
    get: () => {
      try {
        return localStore()?.getItem(key) === '1';
      } catch {
        return false;
      }
    },
    set: () => {
      try {
        localStore()?.setItem(key, '1');
      } catch {
        // Not remembering is fine.
      }
    },
  };
}
