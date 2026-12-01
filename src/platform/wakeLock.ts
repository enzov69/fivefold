/**
 * Keeps the screen on while a workout is open. The browser drops the lock whenever the app
 * is hidden, so it is requested again each time the app comes back.
 * Returns a function that releases it.
 */
export function keepScreenOn(): () => void {
  let sentinel: WakeLockSentinel | null = null;
  let active = true;

  const acquire = async () => {
    if (!active || sentinel || document.visibilityState !== 'visible' || !navigator.wakeLock) return;
    try {
      const lock = await navigator.wakeLock.request('screen');
      if (!active) {
        void lock.release().catch(() => undefined);
        return;
      }
      sentinel = lock;
      lock.addEventListener('release', () => {
        sentinel = null;
      });
    } catch {
      sentinel = null;
    }
  };
  const onVisibility = () => void acquire();

  document.addEventListener('visibilitychange', onVisibility);
  void acquire();
  return () => {
    active = false;
    document.removeEventListener('visibilitychange', onVisibility);
    void sentinel?.release().catch(() => undefined);
    sentinel = null;
  };
}
