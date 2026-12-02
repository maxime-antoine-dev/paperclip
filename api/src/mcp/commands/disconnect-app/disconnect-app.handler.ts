import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { ApiError } from '../../../common/api-error';
import { DisconnectAppCommand } from './disconnect-app.command';

@CommandHandler(DisconnectAppCommand)
export class DisconnectAppHandler implements ICommandHandler<DisconnectAppCommand, void> {
  constructor(private readonly dataSource: DataSource) {}

  async execute({ userId, clientId }: DisconnectAppCommand): Promise<void> {
    const removed = await this.dataSource.transaction(async (m) => {
      const consents = await m.query<{ n: number }[]>('select count(*) as n from oauthConsent where userId = ? and clientId = ?', [userId, clientId]);
      // Access tokens first: they point at the refresh tokens.
      await m.query('delete from oauthAccessToken where userId = ? and clientId = ?', [userId, clientId]);
      await m.query('delete from oauthRefreshToken where userId = ? and clientId = ?', [userId, clientId]);
      await m.query('delete from oauthConsent where userId = ? and clientId = ?', [userId, clientId]);
      return consents[0]?.n ?? 0;
    });
    if (!removed) throw new ApiError('NOT_FOUND', 'This app is not connected to your account.');
  }
}
