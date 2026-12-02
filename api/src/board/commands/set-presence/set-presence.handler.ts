import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { ApiError } from '../../../common/api-error';
import { LiveEventsService } from '../../../live-events/live-events.service';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { SetPresenceCommand } from './set-presence.command';

/**
 * Presence lives in memory, with the open streams (LiveEventsService). A stream that is
 * gone answers NOT_FOUND, and the app reconnects.
 */
@CommandHandler(SetPresenceCommand)
export class SetPresenceHandler implements ICommandHandler<SetPresenceCommand, void> {
  constructor(
    private readonly access: ProjectAccessService,
    private readonly live: LiveEventsService,
  ) {}

  async execute(cmd: SetPresenceCommand): Promise<void> {
    if (!cmd.viewer.user) throw new ApiError('SIGN_IN_REQUIRED', 'Sign in first.');
    const { project, user } = await this.access.check(cmd.projectId, cmd.viewer, 'viewer');
    const capsuleId = typeof cmd.capsuleId === 'string' && cmd.capsuleId.length <= 100 ? cmd.capsuleId : null;
    const view = cmd.view === 'write' ? 'write' : 'board';
    if (typeof cmd.connection !== 'string' || !this.live.focus(project.id, cmd.connection, user!.id, capsuleId, view)) {
      throw new ApiError('NOT_FOUND', 'This live connection is closed.');
    }
  }
}
