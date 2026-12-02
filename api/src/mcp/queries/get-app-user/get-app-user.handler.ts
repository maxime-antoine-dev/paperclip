import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import type { SessionUser } from '../../../common/session/session-user';
import { GetAppUserQuery } from './get-app-user.query';

export type AppUser = { user: SessionUser; app: { clientId: string; name: string } };

type Row = { id: string; name: string; email: string; image: string | null; email_verified: number; client_name: string | null };

/** Better Auth's tables (oauthConsent, oauthClient, user), read as they are. A suspended account (lot 7) has no app user. */
@QueryHandler(GetAppUserQuery)
export class GetAppUserHandler implements IQueryHandler<GetAppUserQuery, AppUser | null> {
  constructor(private readonly dataSource: DataSource) {}

  async execute({ userId, clientId }: GetAppUserQuery): Promise<AppUser | null> {
    const [row] = await this.dataSource.query<Row[]>(
      `select u.id, u.name, u.email, u.image, u.emailVerified as email_verified, c.name as client_name
       from "user" u join oauthConsent k on k.userId = u.id join oauthClient c on c.clientId = k.clientId
       where u.id = ? and k.clientId = ? and coalesce(c.disabled, 0) = 0
         and not exists (select 1 from account_suspension x where x.user_id = u.id) limit 1`,
      [userId, clientId],
    );
    if (!row) return null;
    return {
      user: { id: row.id, name: row.name, email: row.email, image: row.image, emailVerified: Boolean(row.email_verified) },
      app: { clientId, name: row.client_name || 'AI app' },
    };
  }
}
