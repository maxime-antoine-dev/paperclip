// The data behind a chart (lot 8): the document of a library source, fetched once per
// version, read with the chart's settings and shaped by its steps, all in the browser. The
// file itself never changes; reading it again is cheap, and a read is kept per settings.

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { DataError, dataFormatOf, readData, type ReadResult, type ReadSettings, type Table } from '@paperclip/core/data';
import { runSteps, type Step, type StepProblem } from '@paperclip/core/steps';
import type { SourceFile } from '@paperclip/core/sources';
import { t } from '../lib/i18n.ts';
import { client, shareHeaders, unwrap } from '../server/client.ts';
import { keys, queryClient } from '../server/query-client.ts';

/** Through the project (anyone on the board can read it) or from your own library. */
export type Via = { projectId: string; share: string | null } | null;

type HasFile = { id: string; file: SourceFile | null; updatedAt: string };

/** Whether a source holds a table paperclip can chart. */
export const isDataSource = (s: { file: SourceFile | null } | null | undefined): boolean =>
  Boolean(s?.file && dataFormatOf(s.file.mime, s.file.name));

async function fetchDocument(sourceId: string, via: Via): Promise<Uint8Array> {
  const data = via
    ? await unwrap(client.GET('/api/projects/{id}/sources/{sid}/file', {
      params: { path: { id: via.projectId, sid: sourceId } }, headers: shareHeaders(via.share), parseAs: 'arrayBuffer',
    }))
    : await unwrap(client.GET('/api/sources/{sid}/file', { params: { path: { sid: sourceId } }, parseAs: 'arrayBuffer' }));
  return new Uint8Array(data as ArrayBuffer);
}

const versionOf = (source: HasFile | null | undefined) => (source?.file ? `${source.updatedAt}:${source.file.size}` : '');
const KEEP = { staleTime: Infinity, gcTime: 10 * 60_000 };

/** The bytes of a source's document, kept per version of the file. */
export function useDocumentBytes(source: HasFile | null | undefined, via: Via) {
  return useQuery({
    queryKey: keys.dataset(source?.id ?? '', versionOf(source)),
    enabled: Boolean(source?.file),
    ...KEEP,
    queryFn: () => fetchDocument(source!.id, via),
  });
}

/** The same bytes, outside a component (an export): from the cache when a chart already showed them. */
export function loadDocumentBytes(source: HasFile, via: Via): Promise<Uint8Array> {
  return queryClient.fetchQuery({ queryKey: keys.dataset(source.id, versionOf(source)), ...KEEP, queryFn: () => fetchDocument(source.id, via) });
}

// A read is kept per file and settings: thumbnails of the same data share it.
const reads = new WeakMap<Uint8Array, Map<string, ReadResult | DataError>>();

function readOnce(bytes: Uint8Array, file: SourceFile, settings: ReadSettings): ReadResult {
  const format = dataFormatOf(file.mime, file.name);
  if (!format) throw new DataError(t('“{name}” is not a table paperclip reads. Use a CSV, TSV or JSON file.', { name: file.name }));
  let byKey = reads.get(bytes);
  if (!byKey) reads.set(bytes, (byKey = new Map()));
  const key = JSON.stringify(settings);
  let r = byKey.get(key);
  if (!r) {
    try {
      r = readData(bytes, format, settings);
    } catch (e) {
      if (!(e instanceof DataError)) throw e;
      r = e;
    }
    byKey.set(key, r);
  }
  if (r instanceof DataError) throw r;
  return r;
}

/** A file read with some settings, or why it cannot be. */
export function readFile(bytes: Uint8Array, file: SourceFile, settings: ReadSettings): { ok: true; read: ReadResult } | { ok: false; error: string } {
  try {
    return { ok: true, read: readOnce(bytes, file, settings) };
  } catch (e) {
    if (e instanceof DataError) return { ok: false, error: e.message };
    throw e;
  }
}

export type Prepared =
  | { ok: true; read: ReadResult; table: Table; problems: StepProblem[] }
  | { ok: false; error: string };

/** Reads a file with a chart's settings and runs its steps. */
export function prepare(bytes: Uint8Array, file: SourceFile, settings: ReadSettings, steps: readonly Step[]): Prepared {
  try {
    const read = readOnce(bytes, file, settings);
    const { table, problems } = runSteps(read.table, steps, { decimal: read.used.decimal, dates: read.used.dates });
    return { ok: true, read, table, problems };
  } catch (e) {
    if (e instanceof DataError) return { ok: false, error: e.message };
    throw e;
  }
}

export function usePrepared(bytes: Uint8Array | undefined, file: SourceFile | null | undefined, settings: ReadSettings, steps: readonly Step[]): Prepared | null {
  const key = JSON.stringify([settings, steps]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => (bytes && file ? prepare(bytes, file, settings, steps) : null), [bytes, file, key]);
}
