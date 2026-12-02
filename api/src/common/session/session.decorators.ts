import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { ApiError } from '../api-error';
import type { SessionUser, Viewer as ViewerType } from './session-user';

/** The signed-in person. Answers 401 when nobody is signed in. */
export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): SessionUser => {
  const user = ctx.switchToHttp().getRequest<Request>().sessionUser;
  if (!user) throw new ApiError('SIGN_IN_REQUIRED', 'Sign in first.');
  return user;
});

/** The share-link token, from the `x-share-token` header or `?share=`. */
export function shareTokenOf(req: Request): string | null {
  const header = req.headers['x-share-token'];
  const query = req.query.share;
  return (typeof header === 'string' && header) || (typeof query === 'string' && query) || null;
}

/** Whoever is asking, signed in or not, with their share-link token if any. */
export const Viewer = createParamDecorator((_: unknown, ctx: ExecutionContext): ViewerType => {
  const req = ctx.switchToHttp().getRequest<Request>();
  return { user: req.sessionUser ?? null, shareToken: shareTokenOf(req) };
});

/**
 * The visitor's address, for per-visitor limits: the connection's own, or behind a reverse
 * proxy (TRUST_PROXY=true) the one the proxy put last in X-Forwarded-For.
 */
export const ClientIp = createParamDecorator((_: unknown, ctx: ExecutionContext): string => {
  const req = ctx.switchToHttp().getRequest<Request>();
  return req.ip ?? req.socket.remoteAddress ?? 'unknown';
});
