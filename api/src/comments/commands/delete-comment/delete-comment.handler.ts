import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { ApiError } from '../../../common/api-error';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { CommentsService } from '../../comments.service';
import type { CommentList } from '../../comments.types';
import { CommentEntity } from '../../entities/comment.entity';
import { DeleteCommentCommand } from './delete-comment.command';

@CommandHandler(DeleteCommentCommand)
export class DeleteCommentHandler implements ICommandHandler<DeleteCommentCommand, CommentList> {
  constructor(
    private readonly access: ProjectAccessService,
    private readonly comments: CommentsService,
    private readonly dataSource: DataSource,
  ) {}

  async execute(cmd: DeleteCommentCommand): Promise<CommentList> {
    const { project, user, role } = await this.access.check(cmd.projectId, cmd.viewer, 'editor');
    const comment = await this.comments.find(project.id, cmd.commentId);
    if (comment.authorId !== user!.id && role !== 'owner') throw new ApiError('NOT_AUTHOR', 'Only its author or the owner can delete a comment.');
    await this.dataSource.transaction((m) => m.delete(CommentEntity, { id: comment.id }));
    this.comments.changed(project.id);
    return this.comments.list(project.id);
  }
}
