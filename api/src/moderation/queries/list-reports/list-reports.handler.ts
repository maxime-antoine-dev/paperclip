import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import type { ReportReason } from '@paperclip/core/moderation';
import type { Audience } from '@paperclip/core/publishing';
import { CONFIG, type Config } from '../../../config/config';
import { pageUrl } from '../../../publishing/page-html';
import { ListReportsQuery } from './list-reports.query';

export type AdminReport = {
  id: string;
  reason: ReportReason;
  details: string;
  /** Where to answer the reader, if they said. */
  email: string | null;
  createdAt: string;
  resolvedAt: string | null;
  resolution: 'removed' | 'dismissed' | null;
  page: {
    id: string;
    title: string;
    url: string;
    audience: Audience;
    /** "up", "unpublished" (by its owner), or "removed" (by the operator). */
    state: 'up' | 'unpublished' | 'removed';
    owner: { id: string; name: string; email: string; suspended: boolean };
  };
};

/** Reports answered at once. */
const PAGE = 200;

type Row = {
  id: string; reason: ReportReason; details: string; email: string | null; created_at: string; resolved_at: string | null; resolution: AdminReport['resolution'];
  page_id: string; title: string; slug: string; audience: Audience; live: number; removed_at: string | null;
  owner_id: string; owner_name: string; owner_email: string; suspended: number;
};

@QueryHandler(ListReportsQuery)
export class ListReportsHandler implements IQueryHandler<ListReportsQuery, { reports: AdminReport[] }> {
  constructor(
    @Inject(CONFIG) private readonly config: Config,
    private readonly dataSource: DataSource,
  ) {}

  async execute({ all }: ListReportsQuery): Promise<{ reports: AdminReport[] }> {
    // The page's owner is the project's: a transferred project's page answers to its new owner.
    const rows = await this.dataSource.query<Row[]>(
      `select r.id, r.reason, r.details, r.email, r.created_at, r.resolved_at, r.resolution,
         pb.id as page_id, pb.title, pb.slug, pb.audience, pb.snapshot is not null as live, pb.removed_at,
         u.id as owner_id, u.name as owner_name, u.email as owner_email,
         exists (select 1 from account_suspension x where x.user_id = u.id) as suspended
       from abuse_report r join publication pb on pb.id = r.publication_id
       join project p on p.id = pb.project_id join "user" u on u.id = p.owner_id
       ${all ? '' : 'where r.resolved_at is null'}
       order by r.resolved_at is not null, r.created_at desc, r.id limit ${PAGE}`,
    );
    return {
      reports: rows.map((r) => ({
        id: r.id, reason: r.reason, details: r.details, email: r.email, createdAt: r.created_at, resolvedAt: r.resolved_at, resolution: r.resolution,
        page: {
          id: r.page_id, title: r.title, url: pageUrl(this.config.appUrl, r.page_id, r.slug), audience: r.audience,
          state: r.removed_at ? 'removed' : r.live ? 'up' : 'unpublished',
          owner: { id: r.owner_id, name: r.owner_name, email: r.owner_email, suspended: Boolean(r.suspended) },
        },
      })),
    };
  }
}
