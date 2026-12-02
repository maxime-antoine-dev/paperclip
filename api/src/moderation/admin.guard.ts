import { type CanActivate, type ExecutionContext, Inject, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { ApiError } from '../common/api-error';
import type { SessionUser } from '../common/session/session-user';
import { CONFIG, type Config } from '../config/config';

/**
 * The operator (lot 7): a signed-in account whose address is in ADMIN_EMAILS and confirmed,
 * so nobody becomes admin by signing up with it first. Without SMTP, the operator confirms it
 * by signing in once with a sign-in link, which only the server's log shows; Better Auth then
 * also drops any password someone else gave the unconfirmed account.
 */
export function isAdmin(config: Config, user: SessionUser | null | undefined): boolean {
  return Boolean(user?.emailVerified && config.adminEmails.includes(user.email.toLowerCase()));
}

/** Answers 401 to someone signed out and 403 to anyone else who is not the operator. */
@Injectable()
export class AdminGuard implements CanActivate {
  constructor(@Inject(CONFIG) private readonly config: Config) {}

  canActivate(ctx: ExecutionContext): boolean {
    const user = ctx.switchToHttp().getRequest<Request>().sessionUser;
    if (!user) throw new ApiError('SIGN_IN_REQUIRED', 'Sign in first.');
    if (!isAdmin(this.config, user)) throw new ApiError('ADMIN_ONLY', 'Only the operator of this server can do this.');
    return true;
  }
}
