import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { ApiError } from '../../../common/api-error';
import { AiConnectionEntity } from '../../entities/ai-connection.entity';
import { RemoveConnectionCommand } from './remove-connection.command';

/** Deletes a connection and its key. If it was the default, the oldest remaining one takes over. */
@CommandHandler(RemoveConnectionCommand)
export class RemoveConnectionHandler implements ICommandHandler<RemoveConnectionCommand, void> {
  constructor(private readonly dataSource: DataSource) {}

  async execute({ user, id }: RemoveConnectionCommand): Promise<void> {
    await this.dataSource.transaction(async (m) => {
      const row = await m.findOneBy(AiConnectionEntity, { id, userId: user.id });
      if (!row) throw new ApiError('NOT_FOUND', 'That AI connection no longer exists.');
      await m.delete(AiConnectionEntity, { id: row.id });
      if (row.isDefault) {
        const next = await m.findOne(AiConnectionEntity, { where: { userId: user.id }, order: { createdAt: 'ASC' } });
        if (next) await m.update(AiConnectionEntity, { id: next.id }, { isDefault: 1 });
      }
    });
  }
}
