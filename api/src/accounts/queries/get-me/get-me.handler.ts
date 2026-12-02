import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import type { SessionUser } from '../../../common/session/session-user';
import { CONFIG, type Config } from '../../../config/config';
import { isAdmin } from '../../../moderation/admin.guard';
import { TermsAcceptanceEntity } from '../../entities/terms-acceptance.entity';
import { GetMeQuery } from './get-me.query';

export type Me = SessionUser & {
  /** Sees the admin page (ADMIN_EMAILS). */
  admin: boolean;
  /** Accepted the server's current terms, or the server asks for none. */
  termsAccepted: boolean;
};

@QueryHandler(GetMeQuery)
export class GetMeHandler implements IQueryHandler<GetMeQuery, { user: Me }> {
  constructor(
    @Inject(CONFIG) private readonly config: Config,
    private readonly dataSource: DataSource,
  ) {}

  async execute({ user }: GetMeQuery): Promise<{ user: Me }> {
    const terms = this.config.terms;
    const termsAccepted = !terms || (await this.dataSource.manager.existsBy(TermsAcceptanceEntity, { userId: user.id, version: terms.version }));
    return { user: { ...user, admin: isAdmin(this.config, user), termsAccepted } };
  }
}
