import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { nowIso } from '../../../common/ids';
import { HasPendingInviteQuery } from './has-pending-invite.query';

@QueryHandler(HasPendingInviteQuery)
export class HasPendingInviteHandler implements IQueryHandler<HasPendingInviteQuery, boolean> {
  constructor(private readonly dataSource: DataSource) {}

  async execute({ email }: HasPendingInviteQuery): Promise<boolean> {
    const rows = await this.dataSource.query<unknown[]>(
      `select 1 from project_invite i join project p on p.id = i.project_id
       where lower(i.email) = lower(?) and i.accepted_at is null and i.revoked_at is null and i.expires_at > ? and p.deleted_at is null
       limit 1`,
      [email, nowIso()],
    );
    return rows.length > 0;
  }
}
