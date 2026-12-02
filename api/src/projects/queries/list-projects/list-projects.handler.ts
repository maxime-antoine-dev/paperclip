import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import type { Role } from '@paperclip/core/model';
import type { ProjectListDto } from '../../dto/project.dto';
import { ListProjectsQuery } from './list-projects.query';

type Row = {
  id: string; title: string; summary: string; created_at: string; updated_at: string; owner_id: string;
  role: Role; owner_name: string; owner_email: string;
};

@QueryHandler(ListProjectsQuery)
export class ListProjectsHandler implements IQueryHandler<ListProjectsQuery, ProjectListDto> {
  constructor(private readonly dataSource: DataSource) {}

  async execute({ userId }: ListProjectsQuery): Promise<ProjectListDto> {
    const rows = await this.dataSource.query<Row[]>(
      `select p.id, p.title, p.summary, p.created_at, p.updated_at, p.owner_id, m.role,
              u.name as owner_name, u.email as owner_email
       from project_member m join project p on p.id = m.project_id join "user" u on u.id = p.owner_id
       where m.user_id = ? and p.deleted_at is null order by p.updated_at desc`,
      [userId],
    );
    return {
      projects: rows.map((r) => ({
        id: r.id, title: r.title, role: r.role, summary: JSON.parse(r.summary) as ProjectListDto['projects'][number]['summary'],
        createdAt: r.created_at, updatedAt: r.updated_at, owner: { id: r.owner_id, name: r.owner_name, email: r.owner_email },
      })),
    };
  }
}
