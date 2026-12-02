import type { NextFunction, Request, Response } from 'express';
import { fromNodeHeaders } from 'better-auth/node';
import type { Auth } from '../../auth/auth';

/** Reads the Better Auth session of every /api request, once, before routing. */
export function sessionMiddleware(auth: Auth) {
  return async (req: Request, _res: Response, next: NextFunction) => {
    if (!req.path.startsWith('/api/')) return next();
    try {
      const s = await auth.api.getSession({ headers: fromNodeHeaders(req.headers) });
      req.sessionUser = s
        ? { id: s.user.id, name: s.user.name, email: s.user.email, image: s.user.image ?? null, emailVerified: s.user.emailVerified }
        : null;
      next();
    } catch (e) {
      next(e);
    }
  };
}
