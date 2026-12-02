import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { exportedSource } from '@paperclip/core/exchange';
import { nowIso } from '../../../common/ids';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { SourceLibraryService, sourceOf } from '../../../sources/source-library.service';
import { ExportProjectQuery } from './export-project.query';

export type ProjectExport = { fileName: string; body: Record<string, unknown> };

@QueryHandler(ExportProjectQuery)
export class ExportProjectHandler implements IQueryHandler<ExportProjectQuery, ProjectExport> {
  constructor(
    private readonly access: ProjectAccessService,
    private readonly library: SourceLibraryService,
  ) {}

  async execute({ projectId, viewer }: ExportProjectQuery): Promise<ProjectExport> {
    const { project, user } = await this.access.check(projectId, viewer, 'viewer');
    const safe = project.title.replace(/[^\w.-]+/g, '-').slice(0, 60) || 'board';
    const sources = [];
    for (const s of await this.library.projectSources(project.id)) {
      const own = user && s.owner.id === user.id ? await this.library.get(s.id) : null;
      sources.push(exportedSource(own ? sourceOf(own) : { ...s, note: '', check: '', visibility: 'friends' }));
    }
    return {
      fileName: `${safe}.paperclip.json`,
      body: {
        format: 'paperclip-board', formatVersion: 2, title: project.title, exportedAt: nowIso(),
        ...(JSON.parse(project.state) as Record<string, unknown>), sources,
      },
    };
  }
}
