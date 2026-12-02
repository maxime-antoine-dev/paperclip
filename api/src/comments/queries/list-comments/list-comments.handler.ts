import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { CommentsService } from '../../comments.service';
import type { CommentList } from '../../comments.types';
import { ListCommentsQuery } from './list-comments.query';

@QueryHandler(ListCommentsQuery)
export class ListCommentsHandler implements IQueryHandler<ListCommentsQuery, CommentList> {
  constructor(
    private readonly access: ProjectAccessService,
    private readonly comments: CommentsService,
  ) {}

  async execute({ projectId, viewer }: ListCommentsQuery): Promise<CommentList> {
    const { project } = await this.access.check(projectId, viewer, 'viewer');
    return this.comments.list(project.id);
  }
}
