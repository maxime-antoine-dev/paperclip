import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { applyOp, normalizeOp, OpError, type LoggedOp, type Op } from '@paperclip/core/ops';
import { LIMITS, summarize, type Actor, type Board } from '@paperclip/core/model';
import { ApiError } from '../common/api-error';
import { nowIso } from '../common/ids';
import { ProjectEntity } from '../projects/entities/project.entity';
import { ProjectsService } from '../projects/projects.service';
import { ProjectSourceEntity } from '../sources/entities/project-source.entity';
import { SourceEntity } from '../sources/entities/source.entity';
import { OpLogEntryEntity } from './entities/op-log-entry.entity';

export type OpResult = { opId: string; ok: true; version?: number } | { opId: string; ok: false; error: string };

/** The library source a change points a capsule to, if any. */
function referencedSource(op: Op): string | null {
  const v = op.op === 'addCapsule' ? op.capsule.sourceId : op.op === 'updateCapsule' ? op.patch.sourceId : undefined;
  return typeof v === 'string' && v ? v : null;
}

/**
 * The write side of a board: changes are applied in order, logged, and folded into
 * `project.state`. This is the only code that writes a board after its creation.
 */
@Injectable()
export class BoardService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly projects: ProjectsService,
  ) {}

  /**
   * Applies changes in order, inside the caller's transaction. A change already applied
   * (same op id) is acknowledged, not repeated. A capsule may point only to a source in
   * the actor's own library, or to one the project already cites (so collaborators can
   * reuse each other's sources inside a project).
   */
  async applyOps(
    m: EntityManager,
    projectId: string,
    ops: { id: string; op: unknown }[],
    actor: Actor,
    userId: string | null,
  ): Promise<{ results: OpResult[]; version: number }> {
    const row = await this.projects.findLive(projectId, m);
    if (!row) throw new ApiError('PROJECT_NOT_FOUND', 'This project no longer exists.');
    let board = JSON.parse(row.state) as Board;
    let version = row.version;
    const results: OpResult[] = [];
    for (const { id: opId, op } of ops) {
      const seen = await m.findOne(OpLogEntryEntity, { select: { version: true }, where: { projectId, opId } });
      if (seen) {
        results.push({ opId, ok: true, version: seen.version });
        continue;
      }
      try {
        const norm: Op = normalizeOp(op);
        const sid = referencedSource(norm);
        if (sid) {
          const src = await m.findOne(SourceEntity, { select: { id: true, ownerId: true }, where: { id: sid } });
          if (!src) throw new OpError('That source is no longer in any library.');
          if (src.ownerId !== userId && !(await m.existsBy(ProjectSourceEntity, { projectId, sourceId: sid }))) {
            throw new OpError('That source is not in your library.');
          }
        }
        const at = nowIso();
        const next = applyOp(board, norm, { at, by: actor });
        if (next === board) {
          results.push({ opId, ok: true });
          continue;
        }
        version += 1;
        await m.insert(OpLogEntryEntity, { projectId, version, opId, op: JSON.stringify(norm), actor: JSON.stringify(actor), userId, at });
        board = next;
        results.push({ opId, ok: true, version });
      } catch (e) {
        if (e instanceof OpError) results.push({ opId, ok: false, error: e.message });
        else throw e;
      }
    }
    if (version !== row.version) {
      const state = JSON.stringify(board);
      if (state.length > LIMITS.boardBytes) throw new ApiError('BOARD_FULL', 'This board has reached its size limit.');
      await m.update(ProjectEntity, { id: projectId }, { state, version, summary: JSON.stringify(summarize(board)), updatedAt: nowIso() });
      await this.projects.syncProjectSources(m, projectId, board);
    }
    return { results, version };
  }

  /** The changes after `since`, in order. */
  async entriesSince(projectId: string, since: number): Promise<LoggedOp[]> {
    const rows = await this.dataSource.manager
      .createQueryBuilder(OpLogEntryEntity, 'o')
      .select(['o.version', 'o.op', 'o.actor', 'o.at'])
      .where('o.project_id = :projectId and o.version > :since', { projectId, since })
      .orderBy('o.version')
      .getMany();
    return rows.map((r) => ({ version: r.version, op: JSON.parse(r.op) as Op, by: JSON.parse(r.actor) as Actor, at: r.at }));
  }
}

/** Too far behind: the client reloads the whole board instead of replaying the log. */
export const MAX_ENTRIES = 500;
