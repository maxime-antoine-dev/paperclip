import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import { DataSource, type FindOptionsWhere } from 'typeorm';
import { ProjectAccessService } from '../../../projects/project-access.service';
import type { PromptDto } from '../../dto/prompt.dto';
import { WritingPromptEntity } from '../../entities/writing-prompt.entity';
import { WritingPromptsService } from '../../writing-prompts.service';
import { ListPromptsQuery } from './list-prompts.query';

@QueryHandler(ListPromptsQuery)
export class ListPromptsHandler implements IQueryHandler<ListPromptsQuery, { prompts: PromptDto[] }> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly access: ProjectAccessService,
    private readonly prompts: WritingPromptsService,
  ) {}

  async execute({ user, projectId }: ListPromptsQuery): Promise<{ prompts: PromptDto[] }> {
    const where: FindOptionsWhere<WritingPromptEntity>[] = [{ ownerId: user.id }];
    if (projectId) {
      // Members only: a share link shows the board, not the prompts of the people in it.
      await this.access.check(projectId, { user, shareToken: null }, 'viewer');
      where.push({ projectId });
    }
    const rows = await this.dataSource.manager.find(WritingPromptEntity, { where, order: { name: 'ASC', id: 'ASC' } });
    return { prompts: await this.prompts.views(rows, user.id) };
  }
}
