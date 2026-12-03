import { CommandBus, CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import type { Board } from '@paperclip/core/model';
import { ApiError } from '../../../common/api-error';
import { AddCommentCommand } from '../../../comments/commands/add-comment/add-comment.command';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { ChangeBoardCommand } from '../change-board/change-board.command';
import type { ChangeBoardResult } from '../change-board/change-board.handler';
import { FinishRequestCommand } from './finish-request.command';

@CommandHandler(FinishRequestCommand)
export class FinishRequestHandler implements ICommandHandler<FinishRequestCommand, ChangeBoardResult> {
  constructor(
    private readonly access: ProjectAccessService,
    private readonly commands: CommandBus,
  ) {}

  async execute({ user, app, projectId, capsuleId, reply }: FinishRequestCommand): Promise<ChangeBoardResult> {
    const { project } = await this.access.check(projectId, { user, shareToken: null }, 'editor');
    const c = (JSON.parse(project.state) as Board).capsules.find((x) => x.id === capsuleId);
    if (!c) throw new ApiError('NOT_FOUND', 'That capsule is not on the board.');
    if (c.aiRequest !== 'waiting') throw new ApiError('INVALID_REQUEST', 'That capsule has no request waiting: list_requests gives those that do.');
    // The answer first: a comment refused (too long, over the quota) leaves the request waiting.
    await this.commands.execute(new AddCommentCommand(project.id, { user, shareToken: null }, capsuleId, reply, app.name));
    return this.commands.execute<ChangeBoardCommand, ChangeBoardResult>(
      new ChangeBoardCommand(user, app, project.id, [{ op: 'updateCapsule', id: capsuleId, patch: { aiRequest: 'done' } }]),
    );
  }
}
