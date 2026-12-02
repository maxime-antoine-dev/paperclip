import type { Actor } from '@paperclip/core/model';

/** The signed-in person, as the session tells it. */
export type SessionUser = { id: string; name: string; email: string; image: string | null; emailVerified: boolean };

/**
 * Who is asking: a signed-in person, someone holding a share link, both, or neither.
 * Commands and queries on a project carry it, and their handler decides what it may do.
 */
export type Viewer = { user: SessionUser | null; shareToken: string | null };

export const actorOf = (u: SessionUser): Actor => ({ kind: 'user', id: u.id, name: u.name || u.email.split('@')[0] });

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Set on every /api request by the session middleware: null when nobody is signed in. */
      sessionUser?: SessionUser | null;
    }
  }
}
