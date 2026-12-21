import { expect, test } from 'vitest';
import { readSavedLayoutItem } from '../src/lib/dashboard-layout';
const item = { i: 'metrics', x: 0, y: 0, w: 6, h: 300 };
test.each([NaN, Infinity, -1, 1.5, 1e50, 100001])('rejects invalid persisted geometry %s', (number) => {
  expect(readSavedLayoutItem({...item, y: number}, 12)).toBeNull();
});
test('rejects zero sizes and normalizes widths and position to the breakpoint', () => {
  expect(readSavedLayoutItem({...item, h: 0}, 12)).toBeNull();
  expect(readSavedLayoutItem({...item, x: 9, w: 12, h: 2}, 6)).toEqual({...item, x: 0, w: 6, h: 40});
});
