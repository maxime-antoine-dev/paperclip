import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { DataSource, IsNull } from 'typeorm';
import type { Role } from '@paperclip/core/model';
import type { Source } from '@paperclip/core/sources';
import { nowIso } from '../../../common/ids';
import { ProjectEntity } from '../../../projects/entities/project.entity';
import { ProjectsService, type PublicUser } from '../../../projects/projects.service';
import { SourceEntity } from '../../../sources/entities/source.entity';
import { sourceOf } from '../../../sources/source-library.service';
import { ExportAccountQuery } from './export-account.query';

export type AccountExport = {
  exportedAt: string;
  user: PublicUser | null;
  projects: { id: string; title: string; createdAt: string; updatedAt: string; board: unknown }[];
  sharedWithMe: { id: string; title: string; role: Role }[];
  sources: Source[];
};

@QueryHandler(ExportAccountQuery)
export class ExportAccountHandler implements IQueryHandler<ExportAccountQuery, AccountExport> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly projects: ProjectsService,
  ) {}

  async execute({ userId }: ExportAccountQuery): Promise<AccountExport> {
    const m = this.dataSource.manager;
    const owned = await m.findBy(ProjectEntity, { ownerId: userId, deletedAt: IsNull() });
    const shared = await this.dataSource.query<{ id: string; title: string; role: Role }[]>(
      `select p.id, p.title, m.role from project_member m join project p on p.id = m.project_id
       where m.user_id = ? and m.role != 'owner' and p.deleted_at is null`,
      [userId],
    );
    const sources = await m.find(SourceEntity, { where: { ownerId: userId }, order: { createdAt: 'ASC' } });
    return {
      exportedAt: nowIso(),
      user: await this.projects.user(userId),
      projects: owned.map((p) => ({ id: p.id, title: p.title, createdAt: p.createdAt, updatedAt: p.updatedAt, board: JSON.parse(p.state) as unknown })),
      sharedWithMe: shared,
      sources: sources.map(sourceOf),
    };
  }
}
