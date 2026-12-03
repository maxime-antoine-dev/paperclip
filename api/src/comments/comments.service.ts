import { Injectable } from '@nestjs/common';
import { EventBus } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import type { Board } from '@paperclip/core/model';
import { ApiError } from '../common/api-error';
import type { ProjectEntity } from '../projects/entities/project.entity';
import { QuotaService } from '../quota/quota.service';
import { WriteBudget } from '../quota/write-budget.service';
import type { CommentList, CommentView } from './comments.types';
import { CommentEntity } from './entities/comment.entity';
import { CommentsChangedEvent } from './events/comments-changed.event';

/** The longest comment, in characters. */
export const COMMENT_MAX = 4000;

type Row = {
  id: string; capsule_id: string; author_id: string; author_name: string | null; body: string; created_at: string;
  edited_at: string | null; resolved_at: string | null; resolved_by: string | null; resolver_name: string | null; via: string | null;
};

/** Comments on capsules (lot 5). Every change answers the project's whole list. */
@Injectable()
export class CommentsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly events: EventBus,
    private readonly quota: QuotaService,
    private readonly budget: WriteBudget,
  ) {}

  /**
   * Lot 12: a comment counts for the project's owner, so `write` is refused well over their
   * quota, and counted against its writer's hour of writing if it succeeds.
   */
  async withRoom<T>(project: ProjectEntity, userId: string, body: string, write: () => Promise<T>): Promise<T> {
    await this.quota.assertRoom(project.ownerId, project.ownerId === userId ? 'yours' : 'project');
    return this.budget.within(userId, Buffer.byteLength(body), write);
  }

  async list(projectId: string): Promise<CommentList> {
    const rows = await this.dataSource.query<Row[]>(
      `select c.id, c.capsule_id, c.author_id, a.name as author_name, c.body, c.created_at, c.edited_at, c.resolved_at,
              c.resolved_by, r.name as resolver_name, c.via
       from comment c left join "user" a on a.id = c.author_id left join "user" r on r.id = c.resolved_by
       where c.project_id = ? order by c.created_at, c.id`,
      [projectId],
    );
    return { comments: rows.map(view) };
  }

  /** The text of a comment: trimmed, not empty, not too long. */
  body(raw: unknown): string {
    const body = typeof raw === 'string' ? raw.trim() : '';
    if (!body) throw new ApiError('INVALID_REQUEST', 'Write something first.');
    if (body.length > COMMENT_MAX) throw new ApiError('INVALID_REQUEST', `A comment is at most ${COMMENT_MAX} characters.`);
    return body;
  }

  /** The capsule must be on the board or in its trash. */
  capsule(project: ProjectEntity, raw: unknown): string {
    const id = typeof raw === 'string' ? raw : '';
    const board = JSON.parse(project.state) as Board;
    if (!id || !(board.capsules.some((c) => c.id === id) || board.trash.some((c) => c.id === id))) {
      throw new ApiError('NOT_FOUND', 'This capsule is not on the board.');
    }
    return id;
  }

  async find(projectId: string, commentId: string): Promise<CommentEntity> {
    const c = await this.dataSource.manager.findOneBy(CommentEntity, { id: commentId, projectId });
    if (!c) throw new ApiError('NOT_FOUND', 'This comment is no longer there.');
    return c;
  }

  changed(projectId: string): void {
    this.events.publish(new CommentsChangedEvent(projectId));
  }
}

const view = (r: Row): CommentView => ({
  id: r.id,
  capsuleId: r.capsule_id,
  author: { id: r.author_id, name: r.author_name ?? 'Someone' },
  body: r.body,
  createdAt: r.created_at,
  editedAt: r.edited_at,
  resolvedAt: r.resolved_at,
  resolvedBy: r.resolved_by ? { id: r.resolved_by, name: r.resolver_name ?? 'Someone' } : null,
  via: r.via,
});
