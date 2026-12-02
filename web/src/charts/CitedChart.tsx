// A chart drawn from the data its capsule cites (lot 8), or why it cannot be: in the
// capsule panel and, between the paragraphs, in redact mode (lot 4).

import { sourceCaption, sourceLabel, type Chart } from '@paperclip/core/charts';
import { Spinner } from '../components/ui.tsx';
import { t } from '../lib/i18n.ts';
import { errorText } from '../server/client.ts';
import type { AnySource } from '../server/library.ts';
import { ChartFigure } from './ChartView.tsx';
import { isDataSource, useDocumentBytes, usePrepared, type Via } from './dataset.ts';

export function CitedChart({ chart, source, via, canEdit, downloads = true }: {
  chart: Chart; source: AnySource | undefined; via: Via; canEdit: boolean; downloads?: boolean;
}) {
  const bytes = useDocumentBytes(isDataSource(source) ? source : null, via);
  const prepared = usePrepared(bytes.data, source?.file, chart.read, chart.steps);
  if (!source) return <p className="panel__meta">{t('Its data is a source that was deleted, or that is still loading.')}</p>;
  if (!isDataSource(source)) return <p className="panel__meta">{t('It reads the source the capsule cites, which is not a table.')}{canEdit ? ` ${t('Edit the chart to pick its data.')}` : ''}</p>;
  if (bytes.isError) return <p className="form-error" role="alert">{errorText(bytes.error)}</p>;
  if (!prepared) return <p className="panel__meta"><Spinner label={t('Loading the data')} /></p>;
  if (!prepared.ok) return <p className="form-error" role="alert">{prepared.error}</p>;
  return (
    <ChartFigure chart={chart} table={prepared.table} caption={sourceCaption(chart, sourceLabel(source))} downloads={downloads}
      notes={prepared.problems.map((p) => t('Step {n} was skipped: {problem}', { n: p.step + 1, problem: p.message }))} />
  );
}
