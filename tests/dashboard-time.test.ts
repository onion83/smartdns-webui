import { expect, test } from 'vitest';
import { dayLabel, nextLocalMidnight } from '../src/lib/dashboard-time';

test('a backend calendar label is preserved without UTC-to-local conversion', () => {
  expect(dayLabel('2026-01-01')).toBe('01-01');
  expect(dayLabel('2026-12-31')).toBe('12-31');
});

test('next midnight advances a calendar day across month and year boundaries', () => {
  const date = new Date(2026, 11, 31);
  const next = new Date(nextLocalMidnight(date.getTime()));
  expect([next.getFullYear(), next.getMonth(), next.getDate(), next.getHours()]).toEqual([2027, 0, 1, 0]);
});


test.each([[2026, 2, 8], [2026, 10, 1]])('next midnight follows the local calendar through DST: %s-%s-%s', (year, month, day) => {
  const start = new Date(year, month, day);
  const expected = new Date(year, month, day + 1);
  expect(nextLocalMidnight(start.getTime())).toBe(expected.getTime());
});
