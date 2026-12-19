import { describe, expect, it } from 'vitest';
import { addMonths, firstDayOfWeek, monthWeeks, weekdayOrder } from '../../src/lib/dates';

describe('month calendar', () => {
  it('lays out a month in weeks starting on the chosen day', () => {
    // December 2026 starts on a Tuesday and has 31 days.
    const monday = monthWeeks(2026, 11, 1);
    expect(monday[0]?.map((d) => d?.getDate() ?? null)).toEqual([null, 1, 2, 3, 4, 5, 6]);
    expect(monday).toHaveLength(5);
    expect(monday.at(-1)?.map((d) => d?.getDate() ?? null)).toEqual([28, 29, 30, 31, null, null, null]);
    const sunday = monthWeeks(2026, 11, 0);
    expect(sunday[0]?.map((d) => d?.getDate() ?? null)).toEqual([null, null, 1, 2, 3, 4, 5]);
  });

  it('fits a month that starts on the first weekday with no blanks', () => {
    // February 2027 starts on a Monday and has 28 days: exactly four weeks.
    const weeks = monthWeeks(2027, 1, 1);
    expect(weeks).toHaveLength(4);
    expect(weeks.flat().every((d) => d !== null)).toBe(true);
  });

  it('orders weekday columns and steps months across years', () => {
    expect(weekdayOrder(1)).toEqual([1, 2, 3, 4, 5, 6, 0]);
    expect(weekdayOrder(6)).toEqual([6, 0, 1, 2, 3, 4, 5]);
    const jan = addMonths(new Date(2026, 11, 18), 1);
    expect([jan.getFullYear(), jan.getMonth(), jan.getDate()]).toEqual([2027, 0, 1]);
    expect(addMonths(new Date(2026, 0, 31), -1).getMonth()).toBe(11);
  });

  it('starts the week on the locale’s first day, Monday when unknown', () => {
    const us = firstDayOfWeek('en-US');
    const gb = firstDayOfWeek('en-GB');
    // Engines without week info fall back to Monday for both.
    expect([0, 1]).toContain(us);
    expect(gb).toBe(1);
    expect(firstDayOfWeek('not a locale!')).toBe(1);
  });
});
