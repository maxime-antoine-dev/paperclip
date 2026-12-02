import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { importBoard, remapSources } from '@paperclip/core/importer';
import { ApiError } from '../../../common/api-error';
import { nowIso } from '../../../common/ids';
import { actorOf } from '../../../common/session/session-user';
import type { ProjectCreatedDto } from '../../../projects/dto/project.dto';
import { ProjectsService, projectTitle } from '../../../projects/projects.service';
import { QuotaService } from '../../../quota/quota.service';
import { SourceLibraryService } from '../../../sources/source-library.service';
import { ImportBoardCommand } from './import-board.command';

@CommandHandler(ImportBoardCommand)
export class ImportBoardHandler implements ICommandHandler<ImportBoardCommand, ProjectCreatedDto> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly projects: ProjectsService,
    private readonly library: SourceLibraryService,
    private readonly quota: QuotaService,
  ) {}

  async execute({ user, file, title }: ImportBoardCommand): Promise<ProjectCreatedDto> {
    let imported: ReturnType<typeof importBoard>;
    try {
      imported = importBoard(file, actorOf(user), nowIso());
    } catch (e) {
      throw new ApiError('INVALID_IMPORT', (e as Error).message);
    }
    const { board, warnings } = imported;
    const name = projectTitle((typeof title === 'string' ? title.trim() : '') || imported.title || 'Imported board');
    const isObj = typeof file === 'object' && file !== null && !Array.isArray(file);
    const fileSources = isObj && Array.isArray((file as { sources?: unknown }).sources) ? (file as { sources: unknown[] }).sources : [];
    const counted = await this.quota.read(user.id);
    const project = await this.dataSource.transaction(async (m) => {
      await this.quota.check(m, counted, Buffer.byteLength(JSON.stringify(board)), 'yours');
      remapSources(board, await this.library.importFromBoardFile(m, user.id, fileSources, warnings), warnings);
      return this.projects.create(m, user.id, name, board);
    });
    return { project: { id: project.id, title: project.title }, warnings };
  }
}
