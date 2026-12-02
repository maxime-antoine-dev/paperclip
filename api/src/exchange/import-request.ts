import { LIMITS, type KindId } from '@paperclip/core/model';
import { SOURCE_LIMITS } from '@paperclip/core/sources';
import type { ImportRequest, ImportTarget } from '@paperclip/core/exchange';
import { ApiError } from '../common/api-error';

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Reads the body of POST /api/import: what the person kept in the preview, and where it
 * goes. The fields of sources and capsules are checked later, by core, as they land.
 */
export function readImportRequest(b: Record<string, unknown>): ImportRequest {
  const bad = (m: string): never => {
    throw new ApiError('INVALID_REQUEST', m);
  };
  const t = isObj(b.target) ? b.target : bad('Choose where the import goes.');
  let target: ImportTarget;
  if (t.kind === 'library') target = { kind: 'library' };
  else if (t.kind === 'project' && typeof t.projectId === 'string' && typeof t.topicId === 'string') {
    target = { kind: 'project', projectId: t.projectId, topicId: t.topicId };
  } else if (t.kind === 'new-project') target = { kind: 'new-project', title: typeof t.title === 'string' ? t.title : '' };
  else return bad('Choose where the import goes.');
  const list = (v: unknown, max: number, what: string): Record<string, unknown>[] => {
    if (v == null) return [];
    if (!Array.isArray(v) || v.some((x) => !isObj(x))) return bad(`"${what}" must be a list of objects.`);
    if (v.length > max) return bad(`At most ${max} ${what} per import.`);
    return v as Record<string, unknown>[];
  };
  const key = (v: unknown) => (typeof v === 'string' && v && v.length <= 100 ? v : bad('Every item needs a key.'));
  const text = (v: unknown) => (typeof v === 'string' ? v : '');
  const ref = (v: unknown) => (typeof v === 'string' && v ? v : null);
  const req: ImportRequest = {
    target,
    markToCheck: b.markToCheck === true,
    sources: list(b.sources, SOURCE_LIMITS.perImport, 'sources').map((s) => ({
      key: key(s.key), use: ref(s.use), fields: isObj(s.fields) ? s.fields : {},
    })),
    topics: target.kind === 'library' ? [] : list(b.topics, LIMITS.topics, 'topics').map((x) => ({ key: key(x.key), title: text(x.title), blurb: text(x.blurb) })),
    capsules: target.kind === 'library' ? [] : list(b.capsules, LIMITS.capsules, 'capsules').map((x) => ({
      title: text(x.title), type: x.type as KindId, detail: text(x.detail), locator: text(x.locator), source: ref(x.source), topic: ref(x.topic),
    })),
  };
  if (!req.sources.length && !req.topics.length && !req.capsules.length) bad('Nothing is ticked, so there is nothing to import.');
  return req;
}
