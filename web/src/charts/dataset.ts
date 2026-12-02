// The data behind a chart (lot 8): the document of a library source, fetched once per
// version, read with the chart's settings and shaped by its steps, all in the browser. The
// file itself never changes; reading it again is cheap, and a read is kept per settings.

import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { DataError, dataFormatOf, readData, type ReadResult, type ReadSettings, type Table } from '@paperclip/core/data';
import { runSteps, type Step, type StepProblem } from '@paperclip/core/steps';
import type { SourceFile } from '@paperclip/core/sources';
import { client, shareHeaders, unwrap } from '../server/client.ts';
import { keys } from '../server/query-client.ts';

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

/** The bytes of a source's document, kept per version of the file. */
export function useDocumentBytes(source: HasFile | null | undefined, via: Via) {
  const version = source?.file ? `${source.updatedAt}:${source.file.size}` : '';
  return useQuery({
    queryKey: keys.dataset(source?.id ?? '', version),
    enabled: Boolean(source?.file),
    staleTime: Infinity,
    gcTime: 10 * 60_000,
    queryFn: () => fetchDocument(source!.id, via),
  });
}

// A read is kept per file and settings: thumbnails of the same data share it.
const reads = new WeakMap<Uint8Array, Map<string, ReadResult | DataError>>();

function readOnce(bytes: Uint8Array, file: SourceFile, settings: ReadSettings): ReadResult {
  const format = dataFormatOf(file.mime, file.name);
  if (!format) throw new DataError(`“${file.name}” is not a table paperclip reads. Use a CSV, TSV or JSON file.`);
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
