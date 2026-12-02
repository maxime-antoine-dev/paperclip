// ECharts, loaded the first time a chart is shown (lot 8), so a board without charts never
// downloads it. Charts are drawn as SVG: crisp at any size, and the same picture the
// server can draw later from the same option.

type Lib = typeof import('./echarts-setup.ts');
export type EchartsInstance = ReturnType<Lib['echarts']['init']>;

let loading: Promise<Lib> | null = null;

export function loadEcharts(): Promise<Lib> {
  loading ??= import('./echarts-setup.ts').catch((e: unknown) => {
    loading = null;
    throw e;
  });
  return loading;
}

/** An ECharts option drawn off-screen, as SVG text. */
export async function svgOf(option: Record<string, unknown>, width: number, height: number): Promise<string> {
  const { echarts } = await loadEcharts();
  const chart = echarts.init(null, null, { renderer: 'svg', ssr: true, width, height });
  try {
    chart.setOption({ ...option, animation: false });
    return chart.renderToSVGString();
  } finally {
    chart.dispose();
  }
}

/** An SVG picture as a PNG, at `scale` times its size. */
export async function pngOf(svg: string, width: number, height: number, scale = 2): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('The picture could not be drawn.'));
      img.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('The picture could not be drawn.');
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, width, height);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The picture could not be drawn.'))), 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Saves a file the browser holds. */
export function download(data: Blob | string, name: string, type = 'text/plain') {
  const url = URL.createObjectURL(typeof data === 'string' ? new Blob([data], { type }) : data);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
