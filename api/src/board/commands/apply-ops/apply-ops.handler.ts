import { CommandHandler, EventBus, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { actorOf } from '../../../common/session/session-user';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { QuotaService } from '../../../quota/quota.service';
import { WriteBudget } from '../../../quota/write-budget.service';
import { BoardService, MAX_ENTRIES, type OpResult } from '../../board.service';
import { BoardChangedEvent } from '../../events/board-changed.event';
import type { LoggedOp } from '@paperclip/core/ops';
import { ApplyOpsCommand } from './apply-ops.command';

export type ApplyOpsResult = { results: OpResult[]; version: number } & ({ reset: true } | { entries: LoggedOp[] });

/**
 * POST /api/projects/:id/ops: the changes of one client, then what it missed from others.
 * AI apps (MCP) and accepted AI proposals come through here too.
 */
@CommandHandler(ApplyOpsCommand)
export class ApplyOpsHandler implements ICommandHandler<ApplyOpsCommand, ApplyOpsResult> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly access: ProjectAccessService,
    private readonly board: BoardService,
    private readonly events: EventBus,
    private readonly quota: QuotaService,
    private readonly budget: WriteBudget,
  ) {}

  async execute({ projectId, viewer, ops, since: rawSince, actor: credited }: ApplyOpsCommand): Promise<ApplyOpsResult> {
    const { project, user } = await this.access.check(projectId, viewer, 'editor');
    // An editor is always signed in: share links give anonymous visitors view access only.
    const actor = credited ?? actorOf(user!);
    // Lot 12: refused well over the owner's quota, and counted against the writer's hour.
    await this.quota.assertRoom(project.ownerId, project.ownerId === user!.id ? 'yours' : 'project');
    const { results, version } = await this.budget.within(user!.id, Buffer.byteLength(JSON.stringify(ops)), () =>
      this.dataSource.transaction((m) => this.board.applyOps(m, project.id, ops, actor, user!.id)));
    if (version !== project.version) this.events.publish(new BoardChangedEvent(project.id, version));
    const since = typeof rawSince === 'number' && Number.isInteger(rawSince) && rawSince >= 0 ? rawSince : -1;
    if (since < 0 || since > version || version - since > MAX_ENTRIES) return { results, version, reset: true };
    return { results, version, entries: await this.board.entriesSince(project.id, since) };
  }
}
