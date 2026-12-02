import fsp from 'node:fs/promises';
import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { CONFIG, type Config } from '../../../config/config';
import { GetAdminOverviewQuery } from './get-admin-overview.query';

export type AdminOverview = {
  accounts: number;
  suspended: number;
  projects: number;
  /** Deleted, waiting for `npm run purge`. */
  deletedProjects: number;
  openReports: number;
  /** Everything stored, deleted projects included, in bytes. */
  storage: { images: number; documents: number; boards: number; publications: number; total: number };
  /** The disk that holds DATA_DIR, in bytes; null where the system does not say. */
  disk: { free: number; size: number } | null;
  limits: { quota: number | null; maxUsers: number | null; signup: 'open' | 'invite-only'; publishing: boolean };
};

const SUMS = `select
  (select count(*) from "user") as accounts,
  (select count(*) from account_suspension) as suspended,
  (select count(*) from project where deleted_at is null) as projects,
  (select count(*) from project where deleted_at is not null) as deleted_projects,
  (select count(*) from abuse_report where resolved_at is null) as open_reports,
  (select coalesce(sum(size), 0) from upload) as images,
  (select coalesce(sum(file_size), 0) from source) as documents,
  (select coalesce(sum(length(cast(state as blob))), 0) from project) + (select coalesce(sum(length(cast(op as blob))), 0) from op_log) as boards,
  (select coalesce(sum(coalesce(length(cast(snapshot as blob)), 0) + files_size), 0) from publication) as publications`;

type Sums = {
  accounts: number; suspended: number; projects: number; deleted_projects: number; open_reports: number;
  images: number; documents: number; boards: number; publications: number;
};

@QueryHandler(GetAdminOverviewQuery)
export class GetAdminOverviewHandler implements IQueryHandler<GetAdminOverviewQuery, AdminOverview> {
  constructor(
    @Inject(CONFIG) private readonly config: Config,
    private readonly dataSource: DataSource,
  ) {}

  async execute(): Promise<AdminOverview> {
    const [s] = await this.dataSource.query<Sums[]>(SUMS);
    const disk = await fsp.statfs(this.config.dataDir).then((f) => ({ free: f.bavail * f.bsize, size: f.blocks * f.bsize })).catch(() => null);
    return {
      accounts: s.accounts,
      suspended: s.suspended,
      projects: s.projects,
      deletedProjects: s.deleted_projects,
      openReports: s.open_reports,
      storage: { images: s.images, documents: s.documents, boards: s.boards, publications: s.publications, total: s.images + s.documents + s.boards + s.publications },
      disk,
      limits: { quota: this.config.quotaBytes, maxUsers: this.config.maxUsers, signup: this.config.signup, publishing: this.config.publishing },
    };
  }
}
