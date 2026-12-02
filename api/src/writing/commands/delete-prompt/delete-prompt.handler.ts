import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { ApiError } from '../../../common/api-error';
import { WritingPromptEntity } from '../../entities/writing-prompt.entity';
import { DeletePromptCommand } from './delete-prompt.command';

@CommandHandler(DeletePromptCommand)
export class DeletePromptHandler implements ICommandHandler<DeletePromptCommand, void> {
  constructor(private readonly dataSource: DataSource) {}

  async execute({ user, promptId }: DeletePromptCommand): Promise<void> {
    // The owner in the WHERE: someone else's prompt is never deleted, even in a race.
    const r = await this.dataSource.transaction((m) => m.delete(WritingPromptEntity, { id: promptId, ownerId: user.id }));
    if (!r.affected) throw new ApiError('NOT_FOUND', 'This prompt does not exist, or is not yours.');
  }
}
