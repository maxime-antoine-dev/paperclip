// The colours and font of charts, read from the tokens (styles/tokens.css), so a chart
// follows the light or dark theme and a design pass changes charts with the rest. No React
// here: the reader of published pieces (lot 9) uses it too; the hook is in use-chart-theme.ts.

import type { ChartTheme } from '@paperclip/core/chart-option';

function read(): ChartTheme {
  const s = getComputedStyle(document.documentElement);
  const v = (name: string) => s.getPropertyValue(name).trim();
  return {
    palette: Array.from({ length: 8 }, (_, i) => v(`--color-chart-${i + 1}`)),
    muted: v('--color-chart-muted'),
    sequential: [v('--color-chart-seq-low'), v('--color-chart-seq-high')],
    diverging: [v('--color-chart-div-low'), v('--color-chart-div-mid'), v('--color-chart-div-high')],
    text: v('--color-ink'),
    faint: v('--color-ink-muted'),
    grid: v('--color-chart-grid'),
    axis: v('--color-chart-axis'),
    surface: v('--color-surface'),
    font: v('--font-sans'),
  };
}

let current: ChartTheme | null = null;
const listeners = new Set<() => void>();
let watching = false;

function watch() {
  if (watching) return;
  watching = true;
  const changed = () => {
    current = read();
    for (const l of listeners) l();
  };
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', changed);
  new MutationObserver(changed).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
}

/** Calls `listener` when the theme changes (the system's light or dark, or the app's choice). */
export function subscribe(listener: () => void) {
  watch();
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** The chart theme now; the same object until the theme changes. */
export function chartTheme(): ChartTheme {
  current ??= read();
  return current;
}

/**
 * The light theme, whatever the screen shows: exports and prints are read on paper. The
 * attribute is set and restored in the same task, so nothing is painted in between.
 */
export function lightChartTheme(): ChartTheme {
  const root = document.documentElement;
  const before = root.getAttribute('data-theme');
  root.setAttribute('data-theme', 'light');
  try {
    return read();
  } finally {
    if (before == null) root.removeAttribute('data-theme'); else root.setAttribute('data-theme', before);
  }
}
