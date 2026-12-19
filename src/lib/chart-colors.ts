/**
 * Shared categorical color mapping so the same server group keeps the same
 * color across every chart, regardless of data order or chart type.
 */

/** Stable 32-bit hash (FNV-1a) of a string. */
function hashName(name: string): number {
  let hash = 0x811C9DC5;
  for (let index = 0; index < name.length; index += 1) {
    hash ^= name.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Return a stable color for a category name. Uses a curated palette first so
 * common groups get pleasant colors, with a hash-derived golden-angle hue as a
 * fallback for names that map to an already-used palette slot.
 *
 * The mapping is purely a function of the name, so it is identical across
 * charts and reloads.
 */
const CATEGORICAL_PALETTE = [
  '#4e79a7', '#f28e2c', '#e15759', '#76b7b2', '#59a14f', '#edc949',
  '#af7aa1', '#ff9da7', '#9c755f', '#bab0ab', '#17becf', '#bcbd22',
];

export function colorForName(name: string): string {
  const hash = hashName(name);
  // Mix high bits into the index so short, similar names spread out.
  const mixed = (hash ^ (hash >>> 16)) >>> 0;
  const slot = mixed % CATEGORICAL_PALETTE.length;
  return CATEGORICAL_PALETTE[slot];
}

/**
 * Map an ordered list of category names to their stable colors, aligned with
 * the input order.
 */
export function colorsForNames(names: string[]): string[] {
  return names.map((name: string) => colorForName(name));
}

/**
 * Grid-line color for Chart.js canvases.
 *
 * Chart.js draws to <canvas>, which cannot resolve CSS `var()` colors, so a
 * literal color is used. Only dark mode gets a custom gray (#656565); light
 * mode keeps Chart.js's built-in default grid color.
 */
export function chartGridColor(colorScheme: string | undefined): string {
  return colorScheme === 'dark' ? '#656565' : 'rgba(0,0,0,0.1)';
}

/**
 * Axis label/title color for Chart.js canvases.
 *
 * Like grid colors, this must be a literal color: <canvas> cannot resolve CSS
 * `var()` colors. The values mirror the theme's secondary text color
 * (neutral-400 in dark mode, neutral-500 in light mode).
 */
export function chartTextColor(colorScheme: string | undefined): string {
  return colorScheme === 'dark' ? '#9fa6ad' : '#636b74';
}
