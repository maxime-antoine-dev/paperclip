// The parts of ECharts paperclip draws with, and nothing else: five chart types, the SVG
// renderer and the components the options of core/chart-option.ts use. Imported only
// through ./echarts.ts, so it lands in its own chunk.

import * as echarts from 'echarts/core';
import { BarChart, HeatmapChart, LineChart, PieChart, ScatterChart } from 'echarts/charts';
import {
  AriaComponent, DataZoomComponent, GridComponent, LegendComponent, TitleComponent, TooltipComponent, VisualMapComponent,
} from 'echarts/components';
import { SVGRenderer } from 'echarts/renderers';

echarts.use([
  LineChart, BarChart, ScatterChart, PieChart, HeatmapChart,
  GridComponent, TooltipComponent, LegendComponent, DataZoomComponent, TitleComponent, VisualMapComponent, AriaComponent,
  SVGRenderer,
]);

export { echarts };
