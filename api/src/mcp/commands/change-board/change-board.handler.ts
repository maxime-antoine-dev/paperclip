import { randomBytes } from 'node:crypto';
import { CommandBus, CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { appActor } from '@paperclip/core/ai';
import type { Board } from '@paperclip/core/model';
import { AiBoardService } from '../../../ai/ai-board.service';
import { ApplyOpsCommand } from '../../../board/commands/apply-ops/apply-ops.command';
import type { ApplyOpsResult } from '../../../board/commands/apply-ops/apply-ops.handler';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { ChangeBoardCommand } from './change-board.command';

export type ChangeBoardResult = { applied: string[]; problems: string[] };

@CommandHandler(ChangeBoardCommand)
export class ChangeBoardHandler implements ICommandHandler<ChangeBoardCommand, ChangeBoardResult> {
  constructor(
    private readonly access: ProjectAccessService,
    private readonly boards: AiBoardService,
    private readonly commands: CommandBus,
  ) {}

  async execute({ user, app, projectId, changes }: ChangeBoardCommand): Promise<ChangeBoardResult> {
    const { project } = await this.access.check(projectId, { user, shareToken: null }, 'editor');
    const actor = appActor(app.clientId, app.name);
    const checked = await this.boards.check(JSON.parse(project.state) as Board, changes, { userId: user.id, projectId: project.id, actor });
    if ('problems' in checked) return { applied: [], problems: checked.problems };
    const batch = `mcp_${randomBytes(9).toString('base64url')}`;
    const r = await this.commands.execute<ApplyOpsCommand, ApplyOpsResult>(
      new ApplyOpsCommand(project.id, { user, shareToken: null }, checked.ops.map((op, i) => ({ id: `${batch}:${i}`, op })), null, actor),
    );
    // A change someone else made in between can make a later one fail: say which.
    return {
      applied: checked.lines.filter((_, i) => r.results[i]?.ok),
      problems: r.results.flatMap((x, i) => (x.ok ? [] : [`${checked.lines[i] ?? `Change ${i + 1}`}: ${x.error}`])),
    };
  }
}
