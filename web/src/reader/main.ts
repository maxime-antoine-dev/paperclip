// The reader of a published piece (lot 9). The page is HTML from the server and reads as it
// is, without this script; the script only turns each chart's still picture into the
// interactive chart (hover, zoom, a legend to hide series) when it comes into view, in the
// reader's light or dark theme. It loads no data: each chart's table is on the page, in a
// JSON island next to it. Built to /reader/reader.js and /reader/reader.css.

import './reader.css';
import { drawChart } from '@paperclip/core/chart-option';
import type { Chart } from '@paperclip/core/charts';
import type { Table } from '@paperclip/core/data';
import { pieceTerms } from '@paperclip/core/writing';
import { loadEcharts, type EchartsInstance } from '../charts/echarts.ts';
import { chartTheme, subscribe } from '../charts/theme.ts';

type Drawn = { chart: Chart; table: Table; instance: EchartsInstance };
const drawn: Drawn[] = [];

async function draw(figure: HTMLElement): Promise<void> {
  const island = document.getElementById(figure.dataset.chart ?? '');
  const still = figure.querySelector<HTMLImageElement>('.chart__still');
  const box = figure.querySelector<HTMLElement>('.chart__drawing');
  if (!island || !box) return;
  let data: { chart: Chart; table: Table };
  try {
    data = JSON.parse(island.textContent ?? '') as { chart: Chart; table: Table };
  } catch {
    return;
  }
  const out = drawChart(data.chart, data.table, chartTheme());
  // Tables and numbers are already on the page; a chart that cannot be drawn keeps its picture.
  if (out.type !== 'echarts') return;
  try {
    const { echarts } = await loadEcharts();
    const canvas = document.createElement('div');
    canvas.className = 'chart__canvas';
    canvas.setAttribute('role', 'img');
    // In the piece's language (lot 6), which the page states, not the reader's interface.
    canvas.setAttribute('aria-label', still?.alt || data.chart.title || pieceTerms(document.documentElement.lang).chart);
    box.append(canvas);
    const instance = echarts.init(canvas, null, { renderer: 'svg' });
    instance.setOption(out.option, true);
    if (still) still.hidden = true;
    new ResizeObserver(() => instance.resize()).observe(canvas);
    drawn.push({ ...data, instance });
  } catch {
    // Offline, or the script failed: the still picture stays.
  }
}

const figures = [...document.querySelectorAll<HTMLElement>('figure[data-chart]')];
if (figures.length) {
  const seen = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      seen.unobserve(e.target);
      void draw(e.target as HTMLElement);
    }
  }, { rootMargin: '300px 0px' });
  for (const f of figures) seen.observe(f);
  // The reader's system switched between light and dark: the charts follow.
  subscribe(() => {
    for (const d of drawn) {
      const out = drawChart(d.chart, d.table, chartTheme());
      if (out.type === 'echarts') d.instance.setOption(out.option, true);
    }
  });
}
