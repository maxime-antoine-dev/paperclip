// The parts of ECharts paperclip draws with, and nothing else: the chart types, the SVG
// renderer and the components the options of core/chart-option.ts use (lot 35 added the
// custom series for chronologies and waterfalls, treemaps, radars, box plots and Sankey
// flows). Imported only through ./echarts.ts, so it lands in its own chunk.

import * as echarts from 'echarts/core';
import { BarChart, BoxplotChart, CustomChart, HeatmapChart, LineChart, PieChart, RadarChart, SankeyChart, ScatterChart, TreemapChart } from 'echarts/charts';
import {
  AriaComponent, DataZoomComponent, GridComponent, LegendComponent, RadarComponent, TitleComponent, TooltipComponent, VisualMapComponent,
} from 'echarts/components';
import { SVGRenderer } from 'echarts/renderers';

echarts.use([
  LineChart, BarChart, ScatterChart, PieChart, HeatmapChart, CustomChart, TreemapChart, RadarChart, BoxplotChart, SankeyChart,
  GridComponent, TooltipComponent, LegendComponent, DataZoomComponent, TitleComponent, VisualMapComponent, AriaComponent, RadarComponent,
  SVGRenderer,
]);

export { echarts };
