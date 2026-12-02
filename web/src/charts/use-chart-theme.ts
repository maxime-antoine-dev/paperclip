import { useSyncExternalStore } from 'react';
import type { ChartTheme } from '@paperclip/core/chart-option';
import { chartTheme, subscribe } from './theme.ts';

/** The chart theme, redrawn when the app or the system switches between light and dark. */
export function useChartTheme(): ChartTheme {
  return useSyncExternalStore(subscribe, chartTheme);
}
