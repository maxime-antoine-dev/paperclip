import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { ApiError } from '../common/api-error';
import { WITHOUT_TERMS } from '../common/session/without-terms.decorator';
import { TermsService } from './terms.service';

/**
 * The server's terms, enforced by the API and not only by the web app (lot 12): a
 * signed-in account that has not accepted the current version gets 403 `TERMS_NOT_ACCEPTED`
 * on every route not marked `@WithoutTerms()`. Visitors who are not signed in are left to
 * each route's own checks. Global (APP_GUARD); AI apps over MCP are checked in mcp.route.ts.
 */
@Injectable()
export class TermsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly terms: TermsService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const user = ctx.switchToHttp().getRequest<Request>().sessionUser;
    if (!user) return true;
    if (this.reflector.getAllAndOverride<boolean>(WITHOUT_TERMS, [ctx.getHandler(), ctx.getClass()])) return true;
    if (await this.terms.hasAccepted(user.id)) return true;
    throw new ApiError('TERMS_NOT_ACCEPTED', 'Accept the terms of use of this server first.');
  }
}
