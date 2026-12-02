import { type DynamicModule, Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccountsModule } from './accounts/accounts.module';
import { AiModule } from './ai/ai.module';
import { AuthModule } from './auth/auth.module';
import { BoardModule } from './board/board.module';
import { ConfigModule } from './config/config.module';
import type { Config } from './config/config';
import { dataSourceOptions } from './database/database';
import { installTransactionSerializer } from './database/transaction-serializer';
import { ExchangeModule } from './exchange/exchange.module';
import { HealthModule } from './health/health.module';
import { LiveEventsModule } from './live-events/live-events.module';
import { MailModule } from './mail/mail.module';
import { McpModule } from './mcp/mcp.module';
import { ModerationModule } from './moderation/moderation.module';
import { ProjectsModule } from './projects/projects.module';
import { PublishingModule } from './publishing/publishing.module';
import { QuotaModule } from './quota/quota.module';
import { ActivityModule } from './activity/activity.module';
import { SearchModule } from './search/search.module';
import { CommentsModule } from './comments/comments.module';
import { FriendsModule } from './friends/friends.module';
import { SharingModule } from './sharing/sharing.module';
import { SourcesModule } from './sources/sources.module';
import { UploadsModule } from './uploads/uploads.module';
import { WritingModule } from './writing/writing.module';

installTransactionSerializer();

/** The whole API. Built from a Config, so the tests can start several apps with different settings. */
@Module({})
export class AppModule {
  static forRoot(config: Config): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ConfigModule.forRoot(config),
        CqrsModule.forRoot(),
        // No retries: a database that does not open is a configuration error, said at once.
        TypeOrmModule.forRoot({ ...dataSourceOptions(config), retryAttempts: 0 }),
        MailModule,
        QuotaModule,
        LiveEventsModule,
        HealthModule,
        AuthModule,
        AccountsModule,
        ProjectsModule,
        BoardModule,
        AiModule,
        McpModule,
        SharingModule,
        UploadsModule,
        SourcesModule,
        ExchangeModule,
        WritingModule,
        PublishingModule,
        FriendsModule,
        CommentsModule,
        ActivityModule,
        SearchModule,
        ModerationModule,
      ],
    };
  }
}
