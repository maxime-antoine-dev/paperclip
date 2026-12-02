import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { QuotaService, type StorageUse } from '../../../quota/quota.service';
import { ListAccountsQuery } from './list-accounts.query';

export type AdminAccount = {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  createdAt: string;
  /** The last time one of its sessions was used; null without a session. */
  lastSeenAt: string | null;
  projects: number;
  storage: StorageUse;
  suspension: { reason: string; at: string } | null;
};

/** Accounts answered at once. */
const PAGE = 200;

type Row = {
  id: string; name: string; email: string; email_verified: number; created_at: string; last_seen: string | null;
  projects: number; reason: string | null; suspended_at: string | null;
};

@QueryHandler(ListAccountsQuery)
export class ListAccountsHandler implements IQueryHandler<ListAccountsQuery, { accounts: AdminAccount[]; more: boolean }> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly quota: QuotaService,
  ) {}

  async execute({ q }: ListAccountsQuery): Promise<{ accounts: AdminAccount[]; more: boolean }> {
    const search = typeof q === 'string' ? q.trim().toLowerCase().slice(0, 100) : '';
    // A plain substring: % and _ mean themselves.
    const like = `%${search.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    const rows = await this.dataSource.query<Row[]>(
      `select u.id, u.name, u.email, u.emailVerified as email_verified, u.createdAt as created_at,
         (select max(s.updatedAt) from session s where s.userId = u.id) as last_seen,
         (select count(*) from project p where p.owner_id = u.id and p.deleted_at is null) as projects,
         x.reason, x.created_at as suspended_at
       from "user" u left join account_suspension x on x.user_id = u.id
       ${search ? `where lower(u.email) like ? escape '\\' or lower(u.name) like ? escape '\\'` : ''}
       order by u.createdAt desc, u.id limit ${PAGE + 1}`,
      search ? [like, like] : [],
    );
    const shown = rows.slice(0, PAGE);
    const storage = await this.quota.usageOf(shown.map((r) => r.id));
    return {
      accounts: shown.map((r) => ({
        id: r.id, name: r.name, email: r.email, emailVerified: Boolean(r.email_verified), createdAt: r.created_at, lastSeenAt: r.last_seen,
        projects: r.projects, storage: storage.get(r.id)!,
        suspension: r.suspended_at ? { reason: r.reason ?? '', at: r.suspended_at } : null,
      })),
      more: rows.length > PAGE,
    };
  }
}
