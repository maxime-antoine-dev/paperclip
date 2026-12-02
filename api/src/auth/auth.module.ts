import { Module } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { CONFIG, type Config } from '../config/config';
import { MailService } from '../mail/mail.service';
import { RemoveAccountFilesCommand } from '../accounts/commands/remove-account-files/remove-account-files.command';
import { HasPendingInviteQuery } from '../sharing/queries/has-pending-invite/has-pending-invite.query';
import { AuthController } from './auth.controller';
import { AuthDatabase } from './auth-database';
import { AUTH, authOptions, createAuth } from './auth';
import { GetServerConfigHandler } from './queries/get-server-config/get-server-config.handler';

@Module({
  controllers: [AuthController],
  providers: [
    AuthDatabase,
    {
      provide: AUTH,
      inject: [CONFIG, AuthDatabase, MailService, CommandBus, QueryBus],
      useFactory: (config: Config, database: AuthDatabase, mail: MailService, commands: CommandBus, queries: QueryBus) =>
        createAuth(
          authOptions(config, database.db, mail, {
            hasPendingInvite: (email) => queries.execute<HasPendingInviteQuery, boolean>(new HasPendingInviteQuery(email)),
            // Awaited, not an event: the account must not go before its files do.
            beforeUserDelete: (userId) => commands.execute<RemoveAccountFilesCommand, void>(new RemoveAccountFilesCommand(userId)),
          }),
        ),
    },
    GetServerConfigHandler,
  ],
  exports: [AUTH],
})
export class AuthModule {}
