import { describe, expect, it } from 'vitest';
import { mergeNotice } from '../../src/state/notices';
import { direction } from '../../src/ui/components/Trend';
import { readyAlertAt, restTiming } from '../../src/ui/hooks/useRestAlerts';

describe('notices', () => {
  it('never hides a more important notice behind a lesser one', () => {
    const info = { level: 'info', text: 'i' } as const;
    const recovery = { level: 'recovery', text: 'r' } as const;
    const error = { level: 'error', text: 'e' } as const;
    expect(mergeNotice(null, info)).toBe(info);
    expect(mergeNotice(recovery, info)).toBe(recovery);
    expect(mergeNotice(info, recovery)).toBe(recovery);
    expect(mergeNotice(recovery, error)).toBe(error);
    expect(mergeNotice(error, { level: 'error', text: 'newer' }).text).toBe('newer');
  });
});

describe('trend arrows', () => {
  it('ignores differences smaller than half a loading step', () => {
    expect(direction(62.5, 60, 2.5)).toBe('up');
    expect(direction(55, 60, 2.5)).toBe('down');
    expect(direction(47.5, 47.627, 2.5)).toBe('same');
    expect(direction(60, undefined, 2.5)).toBe('same');
  });
});

describe('rest timing', () => {
  const rest = { kind: 'work', startedAt: 0, duration: 180 } as const;
  it('counts down, then over', () => {
    expect(restTiming(rest, 30_000)).toMatchObject({ elapsed: 30, remaining: 150, over: false, sinceAlert: null });
    expect(restTiming(rest, 125_000)).toMatchObject({ over: false, sinceAlert: 5 });
    expect(restTiming(rest, 181_000)).toMatchObject({ over: true, sinceAlert: 1 });
  });
  it('has no "get ready" alert for short rests', () => {
    expect(restTiming({ ...rest, duration: 90 }, 60_000).sinceAlert).toBeNull();
  });
  it('plays the "get ready" alert when the setting says, or not at all', () => {
    expect(readyAlertAt(180, 30)).toBe(150);
    expect(readyAlertAt(180, 90)).toBe(90);
    expect(readyAlertAt(180, 0)).toBeNull();
    expect(readyAlertAt(120, 180)).toBeNull();
    expect(restTiming(rest, 125_000, 30)).toMatchObject({ sinceAlert: null });
    expect(restTiming(rest, 155_000, 30)).toMatchObject({ sinceAlert: 5 });
    expect(restTiming(rest, 95_000, 90)).toMatchObject({ sinceAlert: 5 });
    expect(restTiming(rest, 170_000, 0)).toMatchObject({ sinceAlert: null });
  });
});
