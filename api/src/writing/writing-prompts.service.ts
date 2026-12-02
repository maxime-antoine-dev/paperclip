import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { BUILT_IN_PROMPTS, type PromptDef, type PromptScope } from '@paperclip/core/prompts';
import { ApiError } from '../common/api-error';
import { UserEntity } from '../auth/entities/user.entity';
import { ProjectsService } from '../projects/projects.service';
import type { PromptDto } from './dto/prompt.dto';
import { WritingPromptEntity } from './entities/writing-prompt.entity';

/** Reading writing prompts (lot 4): as views for the browser, and as a prompt to run. */
@Injectable()
export class WritingPromptsService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly projects: ProjectsService,
  ) {}

  /** The browser's view of prompts, with their owner's name and the live project they are shared with. */
  async views(rows: WritingPromptEntity[], userId: string, m: EntityManager = this.dataSource.manager): Promise<PromptDto[]> {
    if (!rows.length) return [];
    const owners = new Map((await m.findBy(UserEntity, [...new Set(rows.map((r) => r.ownerId))].map((id) => ({ id })))).map((u) => [u.id, u.name || u.email.split('@')[0]]));
    const titles = new Map<string, string | null>();
    for (const id of new Set(rows.map((r) => r.projectId).filter((x): x is string => Boolean(x)))) {
      titles.set(id, (await this.projects.findLive(id, m))?.title ?? null);
    }
    return rows.map((r) => {
      // A prompt shared with a project that was deleted reads as private.
      const title = r.projectId ? titles.get(r.projectId) ?? null : null;
      return {
        id: r.id, name: r.name, body: r.body, scope: JSON.parse(r.scope) as PromptScope[], answers: r.answers,
        projectId: title ? r.projectId : null, projectTitle: title,
        owner: { id: r.ownerId, name: owners.get(r.ownerId) ?? '' }, mine: r.ownerId === userId, updatedAt: r.updatedAt,
      };
    });
  }

  /**
   * The prompt to run in a project: a built-in one by its id, or one of yours, or one shared
   * with this project. Access to the project is checked by the caller.
   */
  async resolve(userId: string, projectId: string, id: unknown): Promise<PromptDef> {
    if (typeof id !== 'string' || !id) throw new ApiError('INVALID_REQUEST', 'Say which prompt to run.');
    const built = BUILT_IN_PROMPTS.find((p) => p.id === id);
    if (built) return built;
    const row = await this.dataSource.manager.findOneBy(WritingPromptEntity, { id });
    if (!row || (row.ownerId !== userId && row.projectId !== projectId)) throw new ApiError('NOT_FOUND', 'This prompt does not exist, or is not shared with this project.');
    return { id: row.id, name: row.name, help: '', scope: JSON.parse(row.scope) as PromptScope[], answers: row.answers, body: row.body };
  }
}
