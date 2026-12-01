import { useEffect, useState } from 'preact/hooks';

/** Re-renders every `ms` milliseconds while `ms` is not null. */
export function useTicker(ms: number | null): void {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (ms === null) return;
    const id = setInterval(() => setTick((n) => n + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
}
