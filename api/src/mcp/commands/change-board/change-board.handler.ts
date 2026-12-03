import { randomBytes } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { CommandBus, CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { appActor, changeWarnings } from '@paperclip/core/ai';
import type { Board } from '@paperclip/core/model';
import { runShot } from '@paperclip/core/runs';
import { AiBoardService } from '../../../ai/ai-board.service';
import { ApplyOpsCommand } from '../../../board/commands/apply-ops/apply-ops.command';
import type { ApplyOpsResult } from '../../../board/commands/apply-ops/apply-ops.handler';
import { nowIso } from '../../../common/ids';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { AppRunEntity } from '../../entities/app-run.entity';
import { ChangeBoardCommand } from './change-board.command';

/**
 * What a change by an AI app did: the changes applied and refused, in words, and (lot 30)
 * what they leave inconsistent on the capsules they touched.
 */
export type ChangeBoardResult = { applied: string[]; problems: string[]; warnings: string[] };

@CommandHandler(ChangeBoardCommand)
export class ChangeBoardHandler implements ICommandHandler<ChangeBoardCommand, ChangeBoardResult> {
  private readonly logger = new Logger('mcp');

  constructor(
    private readonly access: ProjectAccessService,
    private readonly boards: AiBoardService,
    private readonly commands: CommandBus,
    private readonly dataSource: DataSource,
  ) {}

  async execute({ user, app, projectId, changes }: ChangeBoardCommand): Promise<ChangeBoardResult> {
    const { project } = await this.access.check(projectId, { user, shareToken: null }, 'editor');
    const actor = appActor(app.clientId, app.name);
    const before = JSON.parse(project.state) as Board;
    const checked = await this.boards.check(before, changes, { userId: user.id, projectId: project.id, actor });
    if ('problems' in checked) return { applied: [], problems: checked.problems, warnings: [] };
    const batch = `mcp_${randomBytes(9).toString('base64url')}`;
    const r = await this.commands.execute<ApplyOpsCommand, ApplyOpsResult>(
      new ApplyOpsCommand(project.id, { user, shareToken: null }, checked.ops.map((op, i) => ({ id: `${batch}:${i}`, op })), null, actor),
    );
    const applied = checked.lines.filter((_, i) => r.results[i]?.ok);
    const ops = checked.ops.filter((_, i) => r.results[i]?.ok);
    // Lot 30: what undoes the call, from the board before it and as the checked changes
    // leave it (a change refused meanwhile is then simply found "changed since").
    if (applied.length) {
      try {
        await this.dataSource.transaction((m) => m.insert(AppRunEntity, {
          id: batch, projectId: project.id, userId: user.id, appId: app.clientId, appName: app.name.slice(0, 80),
          lines: JSON.stringify(applied), shot: JSON.stringify(runShot(before, checked.after, ops)), createdAt: nowIso(), undoneAt: null, undoneBy: null,
        }));
      } catch (e) {
        // The changes are made: a run that cannot be kept only cannot be undone from the activity.
        this.logger.warn(`An app's run could not be kept for undo: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    // A change someone else made in between can make a later one fail: say which, and warn
    // only about what was applied, on the board as it is then.
    let warnings: string[] = [];
    if (applied.length === checked.ops.length) warnings = changeWarnings(checked.after, ops);
    else if (applied.length) {
      const { project: saved } = await this.access.check(projectId, { user, shareToken: null }, 'viewer');
      warnings = changeWarnings(JSON.parse(saved.state) as Board, ops);
    }
    return { applied, problems: r.results.flatMap((x, i) => (x.ok ? [] : [`${checked.lines[i] ?? `Change ${i + 1}`}: ${x.error}`])), warnings };
  }
}
