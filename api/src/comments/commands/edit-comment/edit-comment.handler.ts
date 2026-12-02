import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { ApiError } from '../../../common/api-error';
import { nowIso } from '../../../common/ids';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { CommentsService } from '../../comments.service';
import type { CommentList } from '../../comments.types';
import { CommentEntity } from '../../entities/comment.entity';
import { EditCommentCommand } from './edit-comment.command';

@CommandHandler(EditCommentCommand)
export class EditCommentHandler implements ICommandHandler<EditCommentCommand, CommentList> {
  constructor(
    private readonly access: ProjectAccessService,
    private readonly comments: CommentsService,
    private readonly dataSource: DataSource,
  ) {}

  async execute(cmd: EditCommentCommand): Promise<CommentList> {
    const { project, user } = await this.access.check(cmd.projectId, cmd.viewer, 'editor');
    const comment = await this.comments.find(project.id, cmd.commentId);
    if (comment.authorId !== user!.id) throw new ApiError('NOT_AUTHOR', 'Only its author can change a comment.');
    const body = this.comments.body(cmd.body);
    if (body !== comment.body) {
      await this.comments.withRoom(project, user!.id, body, () =>
        this.dataSource.transaction((m) => m.update(CommentEntity, { id: comment.id }, { body, editedAt: nowIso() })));
      this.comments.changed(project.id);
    }
    return this.comments.list(project.id);
  }
}
