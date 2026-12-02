// The HTTP API. Every project route checks access first: a member's role, or a share-link
// token (header `x-share-token` or `?share=`), which gives anonymous visitors view access.

import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Hono, type Context } from 'hono';
import { streamSSE } from 'hono/streaming';
import { serveStatic } from '@hono/node-server/serve-static';
import { getConnInfo } from '@hono/node-server/conninfo';
import type { Config } from './config.ts';
import type { Auth } from './auth.ts';
import type { Mailer } from './mail.ts';
import { actionMail } from './mail.ts';
import type { Hub } from './hub.ts';
import { RANK, StoreError, sourceOf, type SourceRow, type StoredFile, type Store, type UserRow } from './store.ts';
import { applyOp, normalizeOp, OpError, type Op } from '@paperclip/core/ops';
import { emptyBoard, INBOX, LIMITS, newId, TEMPLATES, type Actor, type Board, type KindId, type Role } from '@paperclip/core/model';
import { importBoard, remapSources } from '@paperclip/core/importer';
import {
  DOCUMENT_TYPES, SOURCE_LIMITS, SourceError, cleanSourceFields, completeSource, documentType, duplicateIndex, findDuplicate,
  sourceKeys, titleFromFileName, type SourceFields,
} from '@paperclip/core/sources';
import {
  IMPORT_CHECK_CAPSULE, IMPORT_CHECK_SOURCE, ImportError, exportedSource, libraryExport,
  type ImportRequest, type ImportResult, type ImportTarget,
} from '@paperclip/core/exchange';

type SessionUser = UserRow & { emailVerified: boolean };
type Env = { Variables: { user: SessionUser | null } };
type Deps = { config: Config; auth: Auth; store: Store; mailer: Mailer; hub: Hub; version: string };

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;
const IMAGE_TYPES: Record<string, string> = {
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/avif': 'avif',
};

/** At most `max` events per key in a sliding hour. */
function limiter(max: number) {
  const hits = new Map<string, number[]>();
  return (key: string) => {
    const t = Date.now();
    const list = (hits.get(key) ?? []).filter((x) => t - x < 3600_000);
    if (list.length >= max) return false;
    list.push(t);
    hits.set(key, list);
    return true;
  };
}

export function createApp({ config, auth, store, mailer, hub, version }: Deps) {
  const app = new Hono<Env>();
  const appOrigin = new URL(config.appUrl).origin;
  const inviteLimit = limiter(40);
  const uploadsDir = path.join(config.dataDir, 'uploads');

  app.onError((err, c) => {
    if (err instanceof HttpError || err instanceof StoreError) return c.json({ error: err.message }, err.status as 400);
    if (err instanceof OpError || err instanceof SourceError || err instanceof ImportError) return c.json({ error: err.message }, 400);
    if (err instanceof SyntaxError) return c.json({ error: 'The request is not valid JSON.' }, 400);
    console.error(err);
    return c.json({ error: 'Something went wrong on the server.' }, 500);
  });

  app.use('*', async (c, next) => {
    await next();
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    c.header('X-Frame-Options', 'DENY');
  });

  // Refuse state-changing requests sent from other sites.
  app.use('/api/*', async (c, next) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(c.req.method)) {
      const origin = c.req.header('origin');
      if (origin && origin !== appOrigin) return c.json({ error: 'Cross-site request refused.' }, 403);
    }
    await next();
  });

  // Sign-in rate limits are per client IP. Behind a reverse proxy (TRUST_PROXY=true) the proxy's
  // X-Forwarded-For is used; otherwise the connection's own address, so clients cannot fake it.
  app.on(['GET', 'POST'], '/api/auth/*', (c) => {
    if (config.trustProxy) return auth.handler(c.req.raw);
    let ip: string | undefined;
    try { ip = getConnInfo(c).remote.address; } catch { /* not a Node socket (tests) */ }
    if (!ip) return auth.handler(c.req.raw);
    const headers = new Headers(c.req.raw.headers);
    headers.set('x-forwarded-for', ip);
    return auth.handler(new Request(c.req.raw, { headers, duplex: 'half' } as RequestInit));
  });

  app.use('/api/*', async (c, next) => {
    const s = await auth.api.getSession({ headers: c.req.raw.headers });
    c.set('user', s ? {
      id: s.user.id, name: s.user.name, email: s.user.email, image: s.user.image ?? null, emailVerified: s.user.emailVerified,
    } : null);
    await next();
  });

  // ---- Helpers -----------------------------------------------------------------------------

  const requireUser = (c: Context<Env>) => c.get('user') ?? (() => { throw new HttpError(401, 'Sign in first.'); })();
  const actorOf = (u: SessionUser): Actor => ({ kind: 'user', id: u.id, name: u.name || u.email.split('@')[0] });
  const shareToken = (c: Context<Env>) => c.req.header('x-share-token') || c.req.query('share') || null;

  const access = (c: Context<Env>, min: Role) => accessProject(c, c.req.param('id') ?? '', min);

  function accessProject(c: Context<Env>, projectId: string, min: Role) {
    const project = store.getProject(projectId);
    const user = c.get('user');
    let role: Role | null = null;
    if (project && user) role = store.roleOf(project.id, user.id);
    if (project && !role) {
      const t = shareToken(c);
      const link = t ? store.activeLink(t) : null;
      // Anonymous visitors can only view, whatever the link allows: editing is attributed to an account.
      if (link && link.project_id === project.id) role = user ? link.role : 'viewer';
    }
    if (!project || !role) throw new HttpError(404, 'This project does not exist, or you do not have access to it.');
    if (RANK[role] < RANK[min]) {
      throw new HttpError(403, min === 'owner' ? 'Only the owner can do this.' : 'You can view this project but not change it.');
    }
    return { project, role, user };
  }

  const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
  const mb = (bytes: number) => Math.round(bytes / 1048576);

  /** Refuses an upload before reading it when it announces more than `max` bytes (plus room for the form). */
  function limitBody(c: Context<Env>, max: number, what: string) {
    const len = Number(c.req.header('content-length'));
    if (Number.isFinite(len) && len > max + 1_048_576) throw new HttpError(413, `${what} are limited to ${mb(max)} MB.`);
  }

  async function body<T = Record<string, unknown>>(c: Context<Env>): Promise<T> {
    const b = await c.req.json();
    if (typeof b !== 'object' || b === null || Array.isArray(b)) throw new HttpError(400, 'The request body must be a JSON object.');
    return b as T;
  }

  function title(v: unknown): string {
    const t = typeof v === 'string' ? v.trim() : '';
    if (!t) throw new HttpError(400, 'A project needs a title.');
    if (t.length > 160) throw new HttpError(400, 'A project title has at most 160 characters.');
    return t;
  }

  const sharedRole = (v: unknown): 'editor' | 'viewer' => {
    if (v === 'editor' || v === 'viewer') return v;
    throw new HttpError(400, 'The role must be "editor" or "viewer".');
  };

  async function sendInvite(projectId: string, projectTitle: string, email: string, role: 'editor' | 'viewer', from: SessionUser) {
    if (!inviteLimit(from.id)) throw new HttpError(429, 'Too many invitations sent in the last hour. Try again later.');
    const raw = store.createInvite(projectId, email, role, from.id);
    const url = `${config.appUrl}/invite/${raw}`;
    await mailer.send(actionMail(email, `${from.name || from.email} shared “${projectTitle}” with you`, [
      `${from.name || from.email} (${from.email}) invited you to ${role === 'editor' ? 'edit' : 'view'} “${projectTitle}” on paperclip.`,
      'The invitation is valid for 14 days.',
    ], { label: 'Open the project', url }));
    // Without real email delivery, the owner gets the link to pass on themselves.
    return mailer.delivery === 'console' ? url : null;
  }

  // ---- Server and account ------------------------------------------------------------------

  app.get('/api/health', (c) => c.json({ ok: true }));

  app.get('/api/config', (c) => c.json({
    version,
    signup: config.signup,
    emailDelivery: mailer.delivery,
    emailVerification: config.smtpUrl !== null,
    providers: [config.github && 'github', config.google && 'google'].filter(Boolean),
  }));

  app.get('/api/me', (c) => c.json({ user: requireUser(c) }));

  app.get('/api/me/export', (c) => {
    const user = requireUser(c);
    c.header('Content-Disposition', `attachment; filename="paperclip-export-${new Date().toISOString().slice(0, 10)}.json"`);
    return c.json(store.exportAccount(user.id));
  });

  // ---- Projects ----------------------------------------------------------------------------

  app.get('/api/projects', (c) => c.json({ projects: store.listProjects(requireUser(c).id) }));

  /**
   * Brings the sources of a version 2 board export into the importer's library and returns how
   * the file's source ids map to library ids. A source you already have is reused rather than
   * copied: the same id (your own export, back on this server), or the same DOI, ISBN or link.
   * Runs inside the caller's transaction.
   */
  function importLibrarySources(userId: string, raw: unknown[], warnings: string[]): Map<string, string> {
    const map = new Map<string, string>();
    const index = duplicateIndex(store.sourceKeysOf(userId));
    let reused = 0;
    for (const [i, item] of raw.slice(0, SOURCE_LIMITS.perImport).entries()) {
      if (!isObj(item) || typeof item.id !== 'string') continue;
      if (store.getSourceRow(item.id)?.owner_id === userId) { map.set(item.id, item.id); reused += 1; continue; }
      const fields = completeSource(item, { lenient: true, warn: (m) => { if (warnings.length < 50) warnings.push(`Source ${i + 1}: ${m}`); } });
      if (!fields.title && !fields.url) continue;
      const dup = findDuplicate(fields, index);
      if (dup) { map.set(item.id, dup.id); reused += 1; continue; }
      const created = store.createSource(userId, fields, null);
      for (const k of sourceKeys(fields)) index.set(k, { id: created.id, doi: fields.doi, isbn: fields.isbn, url: fields.url });
      map.set(item.id, created.id);
    }
    if (raw.length > SOURCE_LIMITS.perImport) warnings.push(`Only the first ${SOURCE_LIMITS.perImport} sources were imported.`);
    if (reused) warnings.push(`${reused} source${reused > 1 ? 's' : ''} matched your library and ${reused > 1 ? 'were' : 'was'} reused.`);
    return map;
  }

  app.post('/api/projects', async (c) => {
    const user = requireUser(c);
    const b = await body(c);
    let board = emptyBoard();
    let name = typeof b.title === 'string' ? b.title.trim() : '';
    let warnings: string[] = [];
    let fileSources: unknown[] | null = null;
    if (b.import != null) {
      try {
        const r = importBoard(b.import, actorOf(user), new Date().toISOString());
        board = r.board;
        warnings = r.warnings;
        name ||= r.title || 'Imported board';
      } catch (e) {
        throw new HttpError(400, (e as Error).message);
      }
      fileSources = isObj(b.import) && Array.isArray(b.import.sources) ? b.import.sources : [];
    } else {
      const tpl = TEMPLATES.find((t) => t.id === b.template) ?? TEMPLATES[0];
      board = emptyBoard([...tpl.topics]);
    }
    const projectTitle = title(name);
    const project = store.transaction(() => {
      if (fileSources) remapSources(board, importLibrarySources(user.id, fileSources, warnings), warnings);
      return store.createProject(user.id, projectTitle, board);
    });
    return c.json({ project: { id: project.id, title: project.title }, warnings }, 201);
  });

  app.get('/api/projects/:id', (c) => {
    const { project, role } = access(c, 'viewer');
    const owner = store.getUser(project.owner_id);
    return c.json({
      project: { id: project.id, title: project.title, role, owner: owner ? { name: owner.name, email: owner.email } : null, updatedAt: project.updated_at },
      board: JSON.parse(project.state),
      version: project.version,
    });
  });

  app.patch('/api/projects/:id', async (c) => {
    const { project } = access(c, 'editor');
    const b = await body(c);
    store.renameProject(project.id, title(b.title));
    hub.publish(project.id, { type: 'meta' });
    return c.json({ ok: true });
  });

  app.delete('/api/projects/:id', (c) => {
    const { project } = access(c, 'owner');
    store.softDeleteProject(project.id);
    hub.publish(project.id, { type: 'deleted' });
    return c.json({ ok: true });
  });

  app.post('/api/projects/:id/leave', (c) => {
    const user = requireUser(c);
    const { project, role } = access(c, 'viewer');
    if (role === 'owner') throw new HttpError(400, 'The owner cannot leave their own project.');
    store.leaveProject(project.id, user.id);
    return c.json({ ok: true });
  });

  /**
   * Format version 2 (lot 2) adds the sources the capsules cite. Your own sources come with
   * your notes; other people's come as their citation only. Version 1 files still import.
   */
  app.get('/api/projects/:id/export', (c) => {
    const { project, user } = access(c, 'viewer');
    const safe = project.title.replace(/[^\w.-]+/g, '-').slice(0, 60) || 'board';
    const sources = store.projectSources(project.id).map((s) => {
      const own = user && s.owner.id === user.id ? store.getSourceRow(s.id) : null;
      return exportedSource(own ? sourceOf(own) : { ...s, note: '', check: '', visibility: 'friends' });
    });
    c.header('Content-Disposition', `attachment; filename="${safe}.paperclip.json"`);
    return c.json({
      format: 'paperclip-board', formatVersion: 2, title: project.title, exportedAt: new Date().toISOString(),
      ...JSON.parse(project.state), sources,
    });
  });

  // ---- Changes and live updates -------------------------------------------------------------

  /** Too far behind: the client reloads the whole board instead of replaying the log. */
  const MAX_ENTRIES = 500;

  app.post('/api/projects/:id/ops', async (c) => {
    const { project, user } = access(c, 'editor');
    const b = await body<{ since?: unknown; ops?: unknown }>(c);
    const since = Number.isInteger(b.since) && (b.since as number) >= 0 ? (b.since as number) : -1;
    if (!Array.isArray(b.ops) || !b.ops.length) throw new HttpError(400, 'No changes sent.');
    if (b.ops.length > LIMITS.opsPerRequest) throw new HttpError(400, `At most ${LIMITS.opsPerRequest} changes per request.`);
    const ops = b.ops.map((o) => {
      if (typeof o !== 'object' || o === null || typeof o.id !== 'string' || !o.id || o.id.length > 80) {
        throw new HttpError(400, 'Every change needs an id.');
      }
      return { id: o.id as string, op: o.op as unknown };
    });
    const { results, version } = store.applyOps(project.id, ops, actorOf(user!), user!.id);
    if (version !== project.version) hub.publish(project.id, { type: 'version', version });
    if (since < 0 || since > version || version - since > MAX_ENTRIES) return c.json({ results, version, reset: true });
    return c.json({ results, version, entries: store.entriesSince(project.id, since) });
  });

  app.get('/api/projects/:id/ops', (c) => {
    const { project } = access(c, 'viewer');
    const since = Number(c.req.query('since'));
    if (!Number.isInteger(since) || since < 0 || since > project.version || project.version - since > MAX_ENTRIES) {
      return c.json({ version: project.version, reset: true });
    }
    return c.json({ version: project.version, entries: store.entriesSince(project.id, since) });
  });

  app.get('/api/projects/:id/events', (c) => {
    const { project } = access(c, 'viewer');
    c.header('X-Accel-Buffering', 'no');
    return streamSSE(c, async (stream) => {
      const unsubscribe = hub.subscribe(project.id, (e) => {
        stream.writeSSE({ event: e.type, data: JSON.stringify(e) }).catch(() => {});
      });
      stream.onAbort(unsubscribe);
      await stream.writeSSE({ event: 'version', data: JSON.stringify({ type: 'version', version: store.getProject(project.id)?.version ?? 0 }) });
      while (!stream.aborted && !stream.closed) {
        await stream.sleep(25_000);
        await stream.writeSSE({ event: 'ping', data: '' }).catch(() => {});
      }
      unsubscribe();
    });
  });

  // ---- Images ------------------------------------------------------------------------------

  app.post('/api/projects/:id/files', async (c) => {
    const { project, user } = access(c, 'editor');
    limitBody(c, config.maxUploadBytes, 'Images');
    const form = await c.req.parseBody();
    const file = form.file;
    if (!(file instanceof File)) throw new HttpError(400, 'Send the image as the "file" field.');
    if (!IMAGE_TYPES[file.type]) throw new HttpError(415, 'Only PNG, JPEG, GIF, WebP and AVIF images can be uploaded for now.');
    if (file.size > config.maxUploadBytes) throw new HttpError(413, `Images are limited to ${Math.round(config.maxUploadBytes / 1048576)} MB.`);
    const name = (file.name || 'image').replace(/[^\w.\- ]+/g, '_').slice(0, 200);
    const uploadId = store.addUpload(project.id, user!.id, name, file.type, file.size);
    const dir = path.join(uploadsDir, project.id);
    await fsp.mkdir(dir, { recursive: true });
    await fsp.writeFile(path.join(dir, uploadId), Buffer.from(await file.arrayBuffer()));
    return c.json({ id: uploadId, ref: `file:${uploadId}`, name }, 201);
  });

  app.get('/api/projects/:id/files/:fileId', async (c) => {
    const { project } = access(c, 'viewer');
    const up = store.getUpload(project.id, c.req.param('fileId'));
    if (!up) throw new HttpError(404, 'No such image.');
    const data = await fsp.readFile(path.join(uploadsDir, project.id, up.id)).catch(() => null);
    if (!data) throw new HttpError(404, 'The image file is missing on the server.');
    c.header('Content-Type', up.mime);
    c.header('Cache-Control', 'private, max-age=31536000, immutable');
    c.header('Content-Disposition', `inline; filename="${up.name.replace(/"/g, '')}"`);
    return c.body(data);
  });

  // ---- Source library (lot 2) --------------------------------------------------------------
  // Your library is yours alone. People in a project see the sources its capsules cite (the
  // citation, not your notes) and can open their documents, through the project's routes.

  const sourcesDir = path.join(config.dataDir, 'sources');
  const SAFE_SEGMENT = /^[\w-]+$/;
  const documentPath = (ownerId: string, sourceId: string) => {
    if (!SAFE_SEGMENT.test(ownerId) || !SAFE_SEGMENT.test(sourceId)) throw new Error('Unsafe document path.');
    return path.join(sourcesDir, ownerId, sourceId);
  };

  type Upload = StoredFile & { data: Buffer };

  async function readDocument(file: File): Promise<Upload> {
    const mime = documentType(file.type, file.name);
    if (!mime) {
      throw new HttpError(415, 'This kind of file cannot be stored. Use a PDF, an image, a Word or OpenDocument file, text, CSV, a spreadsheet, an EPUB or an audio file.');
    }
    if (file.size > config.maxDocumentBytes) throw new HttpError(413, `Documents are limited to ${mb(config.maxDocumentBytes)} MB.`);
    const data = Buffer.from(await file.arrayBuffer());
    const name = (file.name || 'document').normalize('NFC').replace(/[^\p{L}\p{N}._\- ()]+/gu, '_').slice(0, 200);
    return { data, name, mime, size: data.length, hash: crypto.createHash('sha256').update(data).digest('hex') };
  }

  async function saveDocument(ownerId: string, sourceId: string, up: Upload) {
    await fsp.mkdir(path.join(sourcesDir, ownerId), { recursive: true });
    await fsp.writeFile(documentPath(ownerId, sourceId), up.data);
  }

  function ownSource(c: Context<Env>) {
    const user = requireUser(c);
    const row = store.getSourceRow(c.req.param('sid') ?? '');
    if (!row || row.owner_id !== user.id) throw new HttpError(404, 'This source is not in your library.');
    return { user, row };
  }

  /** Open boards that cite the source reload their sources. */
  const announce = (projectIds: string[]) => { for (const pid of projectIds) hub.publish(pid, { type: 'sources' }); };

  async function serveDocument(c: Context<Env>, row: SourceRow) {
    if (!row.file_name || !row.file_mime) throw new HttpError(404, 'This source has no document.');
    // The document can be replaced at the same address, so browsers revalidate (cheaply, by hash).
    const etag = `"${row.file_hash}"`;
    c.header('ETag', etag);
    c.header('Cache-Control', 'private, no-cache');
    if (c.req.header('if-none-match') === etag) return c.body(null, 304);
    const data = await fsp.readFile(documentPath(row.owner_id, row.id)).catch(() => null);
    if (!data) throw new HttpError(404, 'The document is missing on the server.');
    const inline = DOCUMENT_TYPES[row.file_mime]?.inline ?? false;
    const ascii = row.file_name.replace(/[^\x20-\x7e]|["\\]/g, '_');
    c.header('Content-Type', row.file_mime);
    c.header('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(row.file_name)}`);
    return c.body(data);
  }

  app.get('/api/sources', (c) => c.json({ sources: store.listSources(requireUser(c).id) }));

  /**
   * Adds a source, as JSON {source, reuse} or as a form with `file`, `source` (JSON text) and
   * `reuse`. With reuse, a source you already have (same DOI, ISBN, link or identical file) is
   * returned instead of a copy: that is what dropping the same document twice does.
   */
  app.post('/api/sources', async (c) => {
    const user = requireUser(c);
    let input: Record<string, unknown> = {};
    let reuse = false;
    let up: Upload | null = null;
    if ((c.req.header('content-type') ?? '').startsWith('multipart/form-data')) {
      limitBody(c, config.maxDocumentBytes, 'Documents');
      const form = await c.req.parseBody();
      if (form.file instanceof File) up = await readDocument(form.file);
      if (typeof form.source === 'string' && form.source) {
        const parsed: unknown = JSON.parse(form.source);
        if (isObj(parsed)) input = parsed;
      }
      reuse = form.reuse === 'true';
    } else {
      const b = await body(c);
      if (isObj(b.source)) input = b.source;
      reuse = b.reuse === true;
    }
    if (!up && !Object.keys(input).length) throw new HttpError(400, 'Send the fields of the source, a document, or both.');
    if (up && !input.title) input = { ...input, title: titleFromFileName(up.name) };
    const fields = completeSource(input, { fileName: up?.name, mime: up?.mime });
    if (!fields.title && !fields.url) throw new HttpError(400, 'A source needs a title or a link.');
    if (reuse) {
      const byKeys = findDuplicate(fields, duplicateIndex(store.sourceKeysOf(user.id)));
      const dup = byKeys ? store.getSourceRow(byKeys.id) : up ? store.sourceByFileHash(user.id, up.hash) : null;
      if (dup) return c.json({ source: sourceOf(dup), reused: true });
    }
    const sid = store.newSourceId();
    if (up) await saveDocument(user.id, sid, up);
    try {
      return c.json({ source: store.createSource(user.id, fields, up, sid), reused: false }, 201);
    } catch (e) {
      if (up) await fsp.rm(documentPath(user.id, sid), { force: true });
      throw e;
    }
  });

  /** The whole library, or the sources listed in ?ids=a,b,c, as a paperclip-library file. */
  app.get('/api/sources/export', (c) => {
    const user = requireUser(c);
    const ids = new Set((c.req.query('ids') ?? '').split(',').filter(Boolean));
    const sources = store.listSources(user.id).filter((s) => !ids.size || ids.has(s.id));
    c.header('Content-Disposition', `attachment; filename="paperclip-library-${new Date().toISOString().slice(0, 10)}.json"`);
    return c.json(libraryExport(sources, new Date().toISOString()));
  });

  app.patch('/api/sources/:sid', async (c) => {
    const { row } = ownSource(c);
    const b = await body(c);
    const patch = cleanSourceFields(isObj(b.source) ? b.source : b);
    // Choosing a kind settles it: lot 3's AI only revisits kinds nobody confirmed.
    if (patch.kind !== undefined && patch.kindUnsure === undefined) patch.kindUnsure = false;
    const { id: _id, file: _file, createdAt: _c, updatedAt: _u, ...current } = sourceOf(row);
    const next: SourceFields = { ...current, ...patch };
    if (!next.title && !next.url) throw new HttpError(400, 'A source needs a title or a link.');
    const source = store.updateSource(row.id, next);
    announce(store.projectsCiting(row.id));
    return c.json({ source });
  });

  app.delete('/api/sources/:sid', async (c) => {
    const { row } = ownSource(c);
    const citing = store.projectsCiting(row.id);
    store.deleteSource(row.id);
    await fsp.rm(documentPath(row.owner_id, row.id), { force: true });
    announce(citing);
    return c.json({ ok: true });
  });

  app.put('/api/sources/:sid/file', async (c) => {
    const { row } = ownSource(c);
    limitBody(c, config.maxDocumentBytes, 'Documents');
    const form = await c.req.parseBody();
    if (!(form.file instanceof File)) throw new HttpError(400, 'Send the document as the "file" field.');
    const up = await readDocument(form.file);
    await saveDocument(row.owner_id, row.id, up);
    const source = store.setSourceFile(row.id, up);
    announce(store.projectsCiting(row.id));
    return c.json({ source });
  });

  app.delete('/api/sources/:sid/file', async (c) => {
    const { row } = ownSource(c);
    await fsp.rm(documentPath(row.owner_id, row.id), { force: true });
    const source = store.setSourceFile(row.id, null);
    announce(store.projectsCiting(row.id));
    return c.json({ source });
  });

  app.get('/api/sources/:sid/file', (c) => serveDocument(c, ownSource(c).row));

  app.get('/api/projects/:id/sources', (c) => {
    const { project } = access(c, 'viewer');
    return c.json({ sources: store.projectSources(project.id) });
  });

  app.get('/api/projects/:id/sources/:sid/file', (c) => {
    const { project } = access(c, 'viewer');
    const sid = c.req.param('sid');
    const row = store.citedBy(project.id, sid) ? store.getSourceRow(sid) : null;
    if (!row) throw new HttpError(404, 'This project does not cite that source.');
    return serveDocument(c, row);
  });

  // ---- Import (lot 2) -----------------------------------------------------------------------
  // The preview (in the browser) reads a chatbot's answer or a library export, and the person
  // unticks and fixes items. This route applies their choices in one transaction: either all
  // of it lands, or nothing does.

  function readImportRequest(b: Record<string, unknown>): ImportRequest {
    const bad = (m: string): never => { throw new HttpError(400, m); };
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
      sources: list(b.sources, SOURCE_LIMITS.perImport, 'sources')
        .map((s) => ({ key: key(s.key), use: ref(s.use), fields: (isObj(s.fields) ? s.fields : {}) as Partial<SourceFields> })),
      topics: target.kind === 'library' ? [] : list(b.topics, LIMITS.topics, 'topics')
        .map((x) => ({ key: key(x.key), title: text(x.title), blurb: text(x.blurb) })),
      capsules: target.kind === 'library' ? [] : list(b.capsules, LIMITS.capsules, 'capsules').map((x) => ({
        title: text(x.title), type: x.type as KindId, detail: text(x.detail), locator: text(x.locator), source: ref(x.source), topic: ref(x.topic),
      })),
    };
    if (!req.sources.length && !req.topics.length && !req.capsules.length) bad('Nothing is ticked, so there is nothing to import.');
    return req;
  }

  app.post('/api/import', async (c) => {
    const user = requireUser(c);
    const req = readImportRequest(await body(c));
    const actor = actorOf(user);
    const { target } = req;
    const project = target.kind === 'project' ? accessProject(c, target.projectId, 'editor').project : null;
    const newTitle = target.kind === 'new-project' ? title(target.title) : '';
    const result = store.transaction((): ImportResult & { version: number } => {
      const ids = new Map<string, string>();
      let sourcesAdded = 0;
      let sourcesReused = 0;
      for (const s of req.sources) {
        if (s.use) {
          const own = store.getSourceRow(s.use);
          if (!own || own.owner_id !== user.id) throw new HttpError(400, 'A source picked as already in your library is not in it any more.');
          ids.set(s.key, own.id);
          sourcesReused += 1;
          continue;
        }
        const input = req.markToCheck && !s.fields.check ? { ...s.fields, check: IMPORT_CHECK_SOURCE } : s.fields;
        const fields = completeSource(input as Record<string, unknown>);
        if (!fields.title && !fields.url) throw new HttpError(400, 'Every source needs a title or a link.');
        ids.set(s.key, store.createSource(user.id, fields, null).id);
        sourcesAdded += 1;
      }
      const done = { sourcesAdded, sourcesReused, topicsAdded: 0, capsulesAdded: 0, projectId: null, version: 0 };
      if (target.kind === 'library') return done;

      const topicIds = new Map<string, string>();
      const ops: Op[] = [];
      for (const t of req.topics) {
        const tid = newId('t');
        topicIds.set(t.key, tid);
        ops.push({ op: 'addTopic', topic: { id: tid, title: t.title, blurb: t.blurb ?? '' } });
      }
      const fallback = target.kind === 'project' ? target.topicId : INBOX;
      for (const cap of req.capsules) {
        ops.push({
          op: 'addCapsule',
          capsule: {
            id: newId('c'), title: cap.title, type: cap.type, detail: cap.detail ?? '', locator: cap.locator ?? '',
            topic: (cap.topic && topicIds.get(cap.topic)) || fallback,
            sourceId: (cap.source && ids.get(cap.source)) || '',
            check: req.markToCheck ? IMPORT_CHECK_CAPSULE : '',
            before: null,
          },
        });
      }
      const added = { topicsAdded: req.topics.length, capsulesAdded: req.capsules.length };
      if (project) {
        const { results, version } = store.applyOps(project.id, ops.map((op) => ({ id: newId('o'), op })), actor, user.id);
        const failed = results.find((r) => !r.ok);
        if (failed && !failed.ok) throw new HttpError(400, `Nothing was imported: ${failed.error}`);
        return { ...done, ...added, projectId: project.id, version };
      }
      let board: Board = emptyBoard();
      const at = new Date().toISOString();
      for (const op of ops) board = applyOp(board, normalizeOp(op), { at, by: actor });
      return { ...done, ...added, projectId: store.createProject(user.id, newTitle, board).id };
    });
    if (project && result.version !== project.version) hub.publish(project.id, { type: 'version', version: result.version });
    const { version: _v, ...out } = result;
    return c.json(out, 201);
  });

  // ---- Sharing (owner) ---------------------------------------------------------------------

  app.get('/api/projects/:id/sharing', (c) => {
    const { project } = access(c, 'owner');
    return c.json(store.sharing(project.id));
  });

  app.post('/api/projects/:id/invites', async (c) => {
    const { project, user } = access(c, 'owner');
    const b = await body(c);
    const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
    if (!EMAIL_RE.test(email)) throw new HttpError(400, 'Enter a valid email address.');
    const role = sharedRole(b.role ?? 'editor');
    if (store.sharing(project.id).members.some((m) => m.email.toLowerCase() === email && !m.viaLink)) {
      throw new HttpError(409, 'This person already has access.');
    }
    const link = await sendInvite(project.id, project.title, email, role, user!);
    return c.json({ ...store.sharing(project.id), inviteLink: link }, 201);
  });

  app.post('/api/projects/:id/invites/:inviteId/resend', async (c) => {
    const { project, user } = access(c, 'owner');
    const inv = store.inviteById(project.id, c.req.param('inviteId'));
    if (!inv || inv.accepted_at || inv.revoked_at) throw new HttpError(404, 'This invitation is no longer pending.');
    const link = await sendInvite(project.id, project.title, inv.email, inv.role, user!);
    return c.json({ ...store.sharing(project.id), inviteLink: link });
  });

  app.delete('/api/projects/:id/invites/:inviteId', (c) => {
    const { project } = access(c, 'owner');
    store.revokeInvite(project.id, c.req.param('inviteId'));
    return c.json(store.sharing(project.id));
  });

  app.patch('/api/projects/:id/members/:userId', async (c) => {
    const { project } = access(c, 'owner');
    const b = await body(c);
    store.setMemberRole(project.id, c.req.param('userId'), sharedRole(b.role));
    hub.publish(project.id, { type: 'access' });
    return c.json(store.sharing(project.id));
  });

  app.delete('/api/projects/:id/members/:userId', (c) => {
    const { project } = access(c, 'owner');
    store.removeMember(project.id, c.req.param('userId'));
    hub.publish(project.id, { type: 'access' });
    return c.json(store.sharing(project.id));
  });

  app.put('/api/projects/:id/link', async (c) => {
    const { project, user } = access(c, 'owner');
    const b = await body(c);
    store.setLink(project.id, b.role == null ? null : sharedRole(b.role), user!.id);
    hub.publish(project.id, { type: 'access' });
    return c.json(store.sharing(project.id));
  });

  // ---- Invitations and links (recipient side) ------------------------------------------------

  function inviteStatus(token: string) {
    const inv = store.inviteByToken(token);
    const project = inv ? store.getProject(inv.project_id) : null;
    if (!inv || !project) throw new HttpError(404, 'This invitation does not exist or the project was deleted.');
    const status = inv.accepted_at ? 'accepted' : inv.revoked_at ? 'revoked' : inv.expires_at < new Date().toISOString() ? 'expired' : 'pending';
    return { inv, project, status } as const;
  }

  app.get('/api/invites/:token', (c) => {
    const { inv, project, status } = inviteStatus(c.req.param('token'));
    const from = store.getUser(inv.invited_by);
    return c.json({ email: inv.email, role: inv.role, status, project: { id: project.id, title: project.title }, invitedBy: from?.name || from?.email || null });
  });

  app.post('/api/invites/:token/accept', (c) => {
    const user = requireUser(c);
    const { inv, project, status } = inviteStatus(c.req.param('token'));
    if (status === 'accepted' && inv.accepted_by === user.id) return c.json({ projectId: project.id });
    if (status !== 'pending') throw new HttpError(410, `This invitation was ${status}.`);
    if (user.email.toLowerCase() !== inv.email.toLowerCase()) {
      throw new HttpError(403, `This invitation was sent to ${inv.email}. You are signed in as ${user.email}.`);
    }
    if (config.smtpUrl && !user.emailVerified) throw new HttpError(403, 'Confirm your email address first.');
    store.acceptInvite(inv, user.id);
    hub.publish(project.id, { type: 'access' });
    return c.json({ projectId: project.id });
  });

  app.get('/api/share/:token', (c) => {
    const link = store.activeLink(c.req.param('token'));
    const project = link ? store.getProject(link.project_id) : null;
    if (!link || !project) throw new HttpError(404, 'This link was turned off or never existed.');
    const user = c.get('user');
    const owner = store.getUser(project.owner_id);
    return c.json({
      project: { id: project.id, title: project.title, owner: owner?.name || null },
      role: link.role,
      memberRole: user ? store.roleOf(project.id, user.id) : null,
    });
  });

  app.post('/api/share/:token/join', (c) => {
    const user = requireUser(c);
    const link = store.activeLink(c.req.param('token'));
    if (!link) throw new HttpError(404, 'This link was turned off or never existed.');
    const role = store.joinViaLink(link, user.id);
    hub.publish(link.project_id, { type: 'access' });
    return c.json({ projectId: link.project_id, role });
  });

  app.all('/api/*', (c) => c.json({ error: 'Not found.' }, 404));

  // ---- The web app (production build) ------------------------------------------------------

  if (fs.existsSync(path.join(config.webDir, 'index.html'))) {
    const root = path.relative(process.cwd(), config.webDir) || '.';
    const indexHtml = fs.readFileSync(path.join(config.webDir, 'index.html'), 'utf8');
    app.use('/assets/*', async (c, next) => {
      await next();
      if (c.res.ok) c.header('Cache-Control', 'public, max-age=31536000, immutable');
    });
    app.use('/*', serveStatic({ root }));
    // Client-side routes (/p/..., /invite/..., /s/...) all load the app shell.
    app.get('*', (c) => {
      c.header('Cache-Control', 'no-cache');
      return c.html(indexHtml);
    });
  }

  return app;
}
