// The HTTP API. Every project route checks access first: a member's role, or a share-link
// token (header `x-share-token` or `?share=`), which gives anonymous visitors view access.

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
import { RANK, StoreError, type Store, type UserRow } from './store.ts';
import { OpError } from '../shared/ops.ts';
import { emptyBoard, LIMITS, TEMPLATES, type Actor, type Role } from '../shared/model.ts';
import { importBoard } from '../shared/importer.ts';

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
    if (err instanceof OpError) return c.json({ error: err.message }, 400);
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

  function access(c: Context<Env>, min: Role) {
    const project = store.getProject(c.req.param('id') ?? '');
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

  app.post('/api/projects', async (c) => {
    const user = requireUser(c);
    const b = await body(c);
    let board = emptyBoard();
    let name = typeof b.title === 'string' ? b.title.trim() : '';
    let warnings: string[] = [];
    if (b.import != null) {
      try {
        const r = importBoard(b.import, actorOf(user), new Date().toISOString());
        board = r.board;
        warnings = r.warnings;
        name ||= r.title || 'Imported board';
      } catch (e) {
        throw new HttpError(400, (e as Error).message);
      }
    } else {
      const tpl = TEMPLATES.find((t) => t.id === b.template) ?? TEMPLATES[0];
      board = emptyBoard([...tpl.topics]);
    }
    const project = store.createProject(user.id, title(name), board);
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

  app.get('/api/projects/:id/export', (c) => {
    const { project } = access(c, 'viewer');
    const safe = project.title.replace(/[^\w.-]+/g, '-').slice(0, 60) || 'board';
    c.header('Content-Disposition', `attachment; filename="${safe}.paperclip.json"`);
    return c.json({ format: 'paperclip-board', formatVersion: 1, title: project.title, exportedAt: new Date().toISOString(), ...JSON.parse(project.state) });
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
