// The colours and font of charts, read from the tokens (styles/tokens.css), so a chart
// follows the light or dark theme and a design pass changes charts with the rest.

import { useSyncExternalStore } from 'react';
import type { ChartTheme } from '@paperclip/core/chart-option';

function read(): ChartTheme {
  const s = getComputedStyle(document.documentElement);
  const v = (name: string) => s.getPropertyValue(name).trim();
  return {
    palette: Array.from({ length: 8 }, (_, i) => v(`--chart-${i + 1}`)),
    muted: v('--chart-muted'),
    sequential: [v('--chart-seq-low'), v('--chart-seq-high')],
    diverging: [v('--chart-div-low'), v('--chart-div-mid'), v('--chart-div-high')],
    text: v('--color-text'),
    faint: v('--color-muted'),
    grid: v('--color-border'),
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

function subscribe(listener: () => void) {
  watch();
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** The chart theme now; the same object until the theme changes. */
export function chartTheme(): ChartTheme {
  current ??= read();
  return current;
}

export function useChartTheme(): ChartTheme {
  return useSyncExternalStore(subscribe, chartTheme);
}
