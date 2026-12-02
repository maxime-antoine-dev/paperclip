import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { AiMessageEntity } from '../../entities/ai-message.entity';
import { AiProposalEntity } from '../../entities/ai-proposal.entity';
import { ClearChatCommand } from './clear-chat.command';

/** Starts the chat over. Changes already accepted stay on the board and in its history. */
@CommandHandler(ClearChatCommand)
export class ClearChatHandler implements ICommandHandler<ClearChatCommand, void> {
  constructor(private readonly dataSource: DataSource) {}

  async execute({ user, projectId }: ClearChatCommand): Promise<void> {
    await this.dataSource.transaction(async (m) => {
      await m.delete(AiProposalEntity, { projectId, userId: user.id });
      await m.delete(AiMessageEntity, { projectId, userId: user.id });
    });
  }
}
