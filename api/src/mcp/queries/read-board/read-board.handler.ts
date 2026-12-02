import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { Board } from '@paperclip/core/model';
import { AiBoardService } from '../../../ai/ai-board.service';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { ReadBoardQuery } from './read-board.query';

@QueryHandler(ReadBoardQuery)
export class ReadBoardHandler implements IQueryHandler<ReadBoardQuery, string> {
  constructor(
    private readonly access: ProjectAccessService,
    private readonly boards: AiBoardService,
  ) {}

  async execute({ user, projectId, capsuleIds }: ReadBoardQuery): Promise<string> {
    const { project, role } = await this.access.check(projectId, { user, shareToken: null }, 'viewer');
    const board = JSON.parse(project.state) as Board;
    if (capsuleIds?.length) return this.boards.readCapsules(board, capsuleIds);
    const { text, truncated } = await this.boards.outline(project.id, board);
    const head = [
      `# ${project.title} (project ${project.id})`,
      `You are ${role === 'viewer' ? 'a viewer: you can read this board, not change it' : `${role === 'owner' ? 'the owner' : 'an editor'}: change_board changes it`}.`,
      truncated ? 'Details are cut short: read capsules in full with read_board and their ids.' : '',
    ].filter(Boolean);
    return `${head.join('\n')}\n\n${text}`;
  }
}
