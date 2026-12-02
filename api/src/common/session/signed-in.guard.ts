import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { ApiError } from '../api-error';

/**
 * Answers 401 before anything reads the body. Routes that take a file use it, so nobody
 * signed out can make the server read an upload; others rely on @CurrentUser().
 */
@Injectable()
export class SignedInGuard implements CanActivate {
  canActivate(ctx: ExecutionContext): boolean {
    if (!ctx.switchToHttp().getRequest<Request>().sessionUser) throw new ApiError('SIGN_IN_REQUIRED', 'Sign in first.');
    return true;
  }
}
