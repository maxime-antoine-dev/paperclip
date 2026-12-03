import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { nowIso, serverId } from '../../../common/ids';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { CommentsService } from '../../comments.service';
import type { CommentList } from '../../comments.types';
import { CommentEntity } from '../../entities/comment.entity';
import { AddCommentCommand } from './add-comment.command';

@CommandHandler(AddCommentCommand)
export class AddCommentHandler implements ICommandHandler<AddCommentCommand, CommentList> {
  constructor(
    private readonly access: ProjectAccessService,
    private readonly comments: CommentsService,
    private readonly dataSource: DataSource,
  ) {}

  async execute(cmd: AddCommentCommand): Promise<CommentList> {
    const { project, user } = await this.access.check(cmd.projectId, cmd.viewer, 'editor');
    const body = this.comments.body(cmd.body);
    const capsuleId = this.comments.capsule(project, cmd.capsuleId);
    await this.comments.withRoom(project, user!.id, body, () => this.dataSource.transaction((m) => m.insert(CommentEntity, {
      id: serverId('cm'), projectId: project.id, capsuleId, authorId: user!.id, body, createdAt: nowIso(), editedAt: null, resolvedAt: null, resolvedBy: null,
      via: cmd.via ? cmd.via.slice(0, 80) : null,
    })));
    this.comments.changed(project.id);
    return this.comments.list(project.id);
  }
}
