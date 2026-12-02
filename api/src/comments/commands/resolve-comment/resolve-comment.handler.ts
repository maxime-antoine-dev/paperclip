import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { ApiError } from '../../../common/api-error';
import { nowIso } from '../../../common/ids';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { CommentsService } from '../../comments.service';
import type { CommentList } from '../../comments.types';
import { CommentEntity } from '../../entities/comment.entity';
import { ResolveCommentCommand } from './resolve-comment.command';

@CommandHandler(ResolveCommentCommand)
export class ResolveCommentHandler implements ICommandHandler<ResolveCommentCommand, CommentList> {
  constructor(
    private readonly access: ProjectAccessService,
    private readonly comments: CommentsService,
    private readonly dataSource: DataSource,
  ) {}

  async execute(cmd: ResolveCommentCommand): Promise<CommentList> {
    const { project, user } = await this.access.check(cmd.projectId, cmd.viewer, 'editor');
    if (typeof cmd.resolved !== 'boolean') throw new ApiError('INVALID_REQUEST', 'Say whether the comment is resolved (resolved: true or false).');
    const comment = await this.comments.find(project.id, cmd.commentId);
    if ((comment.resolvedAt !== null) !== cmd.resolved) {
      const patch = cmd.resolved ? { resolvedAt: nowIso(), resolvedBy: user!.id } : { resolvedAt: null, resolvedBy: null };
      await this.dataSource.transaction((m) => m.update(CommentEntity, { id: comment.id }, patch));
      this.comments.changed(project.id);
    }
    return this.comments.list(project.id);
  }
}
