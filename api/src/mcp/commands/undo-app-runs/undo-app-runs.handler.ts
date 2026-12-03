import { CommandBus, CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource, In, IsNull } from 'typeorm';
import type { Board } from '@paperclip/core/model';
import { applyOp, OpError, type Op } from '@paperclip/core/ops';
import { undoRun, type RunShot } from '@paperclip/core/runs';
import { ApplyOpsCommand } from '../../../board/commands/apply-ops/apply-ops.command';
import type { ApplyOpsResult } from '../../../board/commands/apply-ops/apply-ops.handler';
import { ApiError } from '../../../common/api-error';
import { nowIso } from '../../../common/ids';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { AppRunEntity } from '../../entities/app-run.entity';
import { UndoAppRunsCommand } from './undo-app-runs.command';

/** What an undo did: the changes made, and those kept because someone changed them since. */
export type UndoAppRunsResult = { undone: number; kept: number };

const MAX_RUNS = 50;

@CommandHandler(UndoAppRunsCommand)
export class UndoAppRunsHandler implements ICommandHandler<UndoAppRunsCommand, UndoAppRunsResult> {
  constructor(
    private readonly access: ProjectAccessService,
    private readonly commands: CommandBus,
    private readonly dataSource: DataSource,
  ) {}

  async execute({ projectId, viewer, runs }: UndoAppRunsCommand): Promise<UndoAppRunsResult> {
    const ids = Array.isArray(runs) ? [...new Set(runs.filter((x): x is string => typeof x === 'string'))] : [];
    if (!ids.length || ids.length > MAX_RUNS) throw new ApiError('INVALID_REQUEST', `Give the runs to undo, at most ${MAX_RUNS}.`);
    const { project, user } = await this.access.check(projectId, viewer, 'editor');

    // Claimed first, so two undos at once do not both apply: the second finds none left.
    const at = nowIso();
    const claimed = await this.dataSource.transaction(async (m) => {
      const rows = await m.find(AppRunEntity, { where: { id: In(ids), projectId: project.id, undoneAt: IsNull() } });
      if (!rows.length) return [];
      await m.createQueryBuilder().update(AppRunEntity).set({ undoneAt: at, undoneBy: user!.id })
        .where('id in (:...ids) and project_id = :pid and undone_at is null', { ids: rows.map((r) => r.id), pid: project.id }).execute();
      return rows;
    });
    if (!claimed.length) throw new ApiError('NOT_FOUND', 'These changes were undone already, or are too old to undo.');

    // Newest first: each run is undone against the board the later ones were undone on.
    claimed.sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : a.id < b.id ? 1 : -1));
    let work = JSON.parse(project.state) as Board;
    const ops: Op[] = [];
    let kept = 0;
    for (const run of claimed) {
      const r = undoRun(work, JSON.parse(run.shot) as RunShot);
      kept += r.kept;
      for (const op of r.ops) {
        try {
          work = applyOp(work, op, { at, by: { kind: 'user', id: user!.id, name: user!.name } });
          ops.push(op);
        } catch (e) {
          if (!(e instanceof OpError)) throw e;
          kept += 1;
        }
      }
    }
    if (!ops.length) return { undone: 0, kept };
    try {
      const batch = `undo_${claimed[0].id}`;
      const r = await this.commands.execute<ApplyOpsCommand, ApplyOpsResult>(
        new ApplyOpsCommand(project.id, viewer, ops.map((op, i) => ({ id: `${batch}:${i}`, op })), null),
      );
      const done = r.results.filter((x) => x.ok).length;
      return { undone: done, kept: kept + ops.length - done };
    } catch (e) {
      // Nothing was applied (a refused batch writes nothing): the runs can be undone again.
      await this.dataSource.transaction((m) => m.createQueryBuilder().update(AppRunEntity).set({ undoneAt: null, undoneBy: null })
        .where('id in (:...ids) and undone_at = :at', { ids: claimed.map((r) => r.id), at }).execute());
      throw e;
    }
  }
}
