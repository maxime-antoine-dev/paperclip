import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { LoggedOp } from '@paperclip/core/ops';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { BoardService, MAX_ENTRIES } from '../../board.service';
import { GetOpsQuery } from './get-ops.query';

export type OpsSince = { version: number } & ({ reset: true } | { entries: LoggedOp[] });

@QueryHandler(GetOpsQuery)
export class GetOpsHandler implements IQueryHandler<GetOpsQuery, OpsSince> {
  constructor(
    private readonly access: ProjectAccessService,
    private readonly board: BoardService,
  ) {}

  async execute({ projectId, viewer, since: raw }: GetOpsQuery): Promise<OpsSince> {
    const { project } = await this.access.check(projectId, viewer, 'viewer');
    const since = Number(raw);
    if (!Number.isInteger(since) || since < 0 || since > project.version || project.version - since > MAX_ENTRIES) {
      return { version: project.version, reset: true };
    }
    return { version: project.version, entries: await this.board.entriesSince(project.id, since) };
  }
}
