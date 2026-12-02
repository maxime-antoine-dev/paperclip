// Express middleware that runs before anything else, Better Auth included.

import type { NextFunction, Request, Response } from 'express';
import type { ErrorBody } from '../api-error';

/** Headers every response carries. */
export function securityHeaders() {
  return (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    next();
  };
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Refuses state-changing requests sent from other sites. The session cookie alone is not enough. */
export function sameOriginWrites(appUrl: string) {
  const appOrigin = new URL(appUrl).origin;
  return (req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (req.path.startsWith('/api/') && !SAFE_METHODS.has(req.method) && origin && origin !== appOrigin) {
      const body: ErrorBody = { error: 'Cross-site request refused.', code: 'CROSS_SITE' };
      res.status(403).json(body);
      return;
    }
    next();
  };
}
