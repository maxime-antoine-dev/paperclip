import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { cleanPrompt, PROMPT_LIMITS, PromptError } from '@paperclip/core/prompts';
import { ApiError } from '../../../common/api-error';
import { nowIso, serverId } from '../../../common/ids';
import { ProjectAccessService } from '../../../projects/project-access.service';
import type { PromptDto } from '../../dto/prompt.dto';
import { WritingPromptEntity } from '../../entities/writing-prompt.entity';
import { WritingPromptsService } from '../../writing-prompts.service';
import { SavePromptCommand } from './save-prompt.command';

@CommandHandler(SavePromptCommand)
export class SavePromptHandler implements ICommandHandler<SavePromptCommand, { prompt: PromptDto }> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly access: ProjectAccessService,
    private readonly prompts: WritingPromptsService,
  ) {}

  async execute({ user, promptId, body }: SavePromptCommand): Promise<{ prompt: PromptDto }> {
    let input;
    try {
      input = cleanPrompt(body);
    } catch (e) {
      if (e instanceof PromptError) throw new ApiError('INVALID_PROMPT', e.message);
      throw e;
    }
    // Sharing with a project takes the right to edit it: its members will run the prompt.
    const projectId = typeof body.projectId === 'string' && body.projectId ? body.projectId : null;
    if (projectId) await this.access.check(projectId, { user, shareToken: null }, 'editor');
    const now = nowIso();
    const row = await this.dataSource.transaction(async (m) => {
      if (promptId) {
        const existing = await m.findOneBy(WritingPromptEntity, { id: promptId });
        if (!existing || existing.ownerId !== user.id) throw new ApiError('NOT_FOUND', 'This prompt does not exist, or is not yours.');
        const next = { ...existing, ...input, scope: JSON.stringify(input.scope), projectId, updatedAt: now };
        await m.save(WritingPromptEntity, next);
        return next;
      }
      if ((await m.countBy(WritingPromptEntity, { ownerId: user.id })) >= PROMPT_LIMITS.perAccount) {
        throw new ApiError('INVALID_PROMPT', `You have ${PROMPT_LIMITS.perAccount} prompts: delete one first.`);
      }
      const created: WritingPromptEntity = {
        id: serverId('pr'), ownerId: user.id, projectId, name: input.name, body: input.body, scope: JSON.stringify(input.scope),
        answers: input.answers, createdAt: now, updatedAt: now,
      };
      await m.insert(WritingPromptEntity, created);
      return created;
    });
    const [prompt] = await this.prompts.views([row], user.id);
    return { prompt };
  }
}
