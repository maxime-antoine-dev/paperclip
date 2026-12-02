import { type CanActivate, type ExecutionContext, Injectable, mixin, type Type } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import type { Request } from 'express';
import type { Role } from '@paperclip/core/model';
import { shareTokenOf } from '../common/session/session.decorators';
import { CheckProjectAccessQuery } from './queries/check-project-access/check-project-access.query';

/**
 * Checks access to the project in `:id` before anything reads the body, for routes that
 * take a file: nobody without access can make the server read an upload. The handler
 * still checks again, as every handler does.
 */
export function ProjectRoleGuard(min: Role): Type<CanActivate> {
  @Injectable()
  class RoleGuard implements CanActivate {
    constructor(private readonly queries: QueryBus) {}

    async canActivate(ctx: ExecutionContext): Promise<boolean> {
      const req = ctx.switchToHttp().getRequest<Request>();
      const id = typeof req.params.id === 'string' ? req.params.id : '';
      await this.queries.execute(new CheckProjectAccessQuery(id, { user: req.sessionUser ?? null, shareToken: shareTokenOf(req) }, min));
      return true;
    }
  }
  return mixin(RoleGuard);
}
