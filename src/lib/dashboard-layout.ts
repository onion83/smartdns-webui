import type { LayoutItem } from 'react-grid-layout';

/** Saved browser state is untrusted input to the grid's geometry calculations. */
export function readSavedLayoutItem(value: unknown, columns: number): Pick<LayoutItem, 'i' | 'x' | 'y' | 'w' | 'h'> | null {
  if (!value || typeof value !== 'object') return null;
  const item = value as Partial<LayoutItem>;
  if (typeof item.i !== 'string' || ![item.x, item.y, item.w, item.h].every((number) => typeof number === 'number' && Number.isFinite(number) && Number.isSafeInteger(number))) return null;
  // Limit restored page dimensions: extreme values can stall grid compaction.
  const { x, y, w, h } = item as LayoutItem;
  if (x < 0 || y < 0 || y > 100000 || w <= 0 || h <= 0 || h > 20000) return null;
  const width = Math.min(w, columns);
  return { i: item.i, x: Math.min(x, columns - width), y, w: width, h: Math.max(40, h) };
}
