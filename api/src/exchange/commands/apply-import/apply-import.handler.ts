import { CommandHandler, EventBus, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { applyOp, normalizeOp, type Op } from '@paperclip/core/ops';
import { emptyBoard, INBOX, newId, type Board } from '@paperclip/core/model';
import { completeSource } from '@paperclip/core/sources';
import { IMPORT_CHECK_CAPSULE, IMPORT_CHECK_SOURCE, type ImportResult } from '@paperclip/core/exchange';
import { ApiError } from '../../../common/api-error';
import { nowIso } from '../../../common/ids';
import { actorOf } from '../../../common/session/session-user';
import { BoardService } from '../../../board/board.service';
import { BoardChangedEvent } from '../../../board/events/board-changed.event';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { ProjectsService, projectTitle } from '../../../projects/projects.service';
import { QuotaService } from '../../../quota/quota.service';
import { WriteBudget } from '../../../quota/write-budget.service';
import { SourceLibraryService } from '../../../sources/source-library.service';
import { readImportRequest } from '../../import-request';
import { ApplyImportCommand } from './apply-import.command';

@CommandHandler(ApplyImportCommand)
export class ApplyImportHandler implements ICommandHandler<ApplyImportCommand, ImportResult> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly access: ProjectAccessService,
    private readonly projects: ProjectsService,
    private readonly board: BoardService,
    private readonly library: SourceLibraryService,
    private readonly events: EventBus,
    private readonly quota: QuotaService,
    private readonly budget: WriteBudget,
  ) {}

  async execute({ user, viewer, body }: ApplyImportCommand): Promise<ImportResult> {
    const req = readImportRequest(body);
    const actor = actorOf(user);
    const { target } = req;
    const project = target.kind === 'project' ? (await this.access.check(target.projectId, viewer, 'editor')).project : null;
    const newTitle = target.kind === 'new-project' ? projectTitle(target.title) : '';
    // Lot 12: sources go to your library and capsules to the board, both refused well over
    // the quota, and the import counts against your hour of writing.
    await this.quota.assertRoom(user.id, 'yours');
    if (project && project.ownerId !== user.id) await this.quota.assertRoom(project.ownerId, 'project');
    const counted = target.kind === 'new-project' ? await this.quota.read(user.id) : null;
    const result = await this.budget.within(user.id, Buffer.byteLength(JSON.stringify(req)), () => this.dataSource.transaction(async (m): Promise<ImportResult & { version: number }> => {
      // A new project is something new to store, about the size of what is imported; an
      // import into a board is an edit, refused only well over the quota (above).
      if (counted) await this.quota.check(m, counted, Buffer.byteLength(JSON.stringify(req)), 'yours');
      const ids = new Map<string, string>();
      let sourcesAdded = 0;
      let sourcesReused = 0;
      for (const s of req.sources) {
        if (s.use) {
          const own = await this.library.get(s.use, m);
          if (!own || own.ownerId !== user.id) throw new ApiError('INVALID_REQUEST', 'A source picked as already in your library is not in it any more.');
          ids.set(s.key, own.id);
          sourcesReused += 1;
          continue;
        }
        const input = req.markToCheck && !s.fields.check ? { ...s.fields, check: IMPORT_CHECK_SOURCE } : s.fields;
        const fields = completeSource(input);
        if (!fields.title && !fields.url) throw new ApiError('INVALID_SOURCE', 'Every source needs a title or a link.');
        ids.set(s.key, (await this.library.create(m, user.id, fields, null)).id);
        sourcesAdded += 1;
      }
      const done = { sourcesAdded, sourcesReused, topicsAdded: 0, capsulesAdded: 0, projectId: null, version: 0 };
      if (target.kind === 'library') return done;

      const topicIds = new Map<string, string>();
      const ops: Op[] = [];
      for (const t of req.topics) {
        const tid = newId('t');
        topicIds.set(t.key, tid);
        ops.push({ op: 'addTopic', topic: { id: tid, title: t.title, blurb: t.blurb ?? '' } });
      }
      const fallback = target.kind === 'project' ? target.topicId : INBOX;
      for (const cap of req.capsules) {
        ops.push({
          op: 'addCapsule',
          capsule: {
            id: newId('c'), title: cap.title, type: cap.type, detail: cap.detail ?? '', locator: cap.locator ?? '',
            topic: (cap.topic && topicIds.get(cap.topic)) || fallback,
            sourceId: (cap.source && ids.get(cap.source)) || '',
            check: req.markToCheck ? IMPORT_CHECK_CAPSULE : '',
            before: null,
          },
        });
      }
      const added = { topicsAdded: req.topics.length, capsulesAdded: req.capsules.length };
      if (project) {
        const { results, version } = await this.board.applyOps(m, project.id, ops.map((op) => ({ id: newId('o'), op })), actor, user.id);
        const failed = results.find((r) => !r.ok);
        if (failed && !failed.ok) throw new ApiError('INVALID_IMPORT', `Nothing was imported: ${failed.error}`);
        return { ...done, ...added, projectId: project.id, version };
      }
      let board: Board = emptyBoard();
      const at = nowIso();
      for (const op of ops) board = applyOp(board, normalizeOp(op), { at, by: actor });
      return { ...done, ...added, projectId: (await this.projects.create(m, user.id, newTitle, board)).id };
    }));
    if (project && result.version !== project.version) this.events.publish(new BoardChangedEvent(project.id, result.version));
    const { version: _v, ...out } = result;
    return out;
  }
}
