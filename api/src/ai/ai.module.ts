import { Module } from '@nestjs/common';
import { ProjectsModule } from '../projects/projects.module';
import { SourcesModule } from '../sources/sources.module';
import { AiBoardService } from './ai-board.service';
import { AiConnectionsService } from './ai-connections.service';
import { AiController } from './ai.controller';
import { ChatController } from './chat.controller';
import { AddConnectionHandler } from './commands/add-connection/add-connection.handler';
import { ChartAiHandler } from './commands/chart-ai/chart-ai.handler';
import { ClearChatHandler } from './commands/clear-chat/clear-chat.handler';
import { DecideProposalHandler } from './commands/decide-proposal/decide-proposal.handler';
import { FormatSourceHandler } from './commands/format-source/format-source.handler';
import { RemoveConnectionHandler } from './commands/remove-connection/remove-connection.handler';
import { SendChatMessageHandler } from './commands/send-chat-message/send-chat-message.handler';
import { UpdateConnectionHandler } from './commands/update-connection/update-connection.handler';
import { GetChatHandler } from './queries/get-chat/get-chat.handler';
import { ListConnectionsHandler } from './queries/list-connections/list-connections.handler';
import { ListModelsHandler } from './queries/list-models/list-models.handler';
import { SecretBox } from './secret-box.service';

@Module({
  imports: [ProjectsModule, SourcesModule],
  controllers: [AiController, ChatController],
  providers: [
    SecretBox, AiConnectionsService, AiBoardService,
    AddConnectionHandler, UpdateConnectionHandler, RemoveConnectionHandler, FormatSourceHandler, ChartAiHandler,
    SendChatMessageHandler, DecideProposalHandler, ClearChatHandler,
    ListConnectionsHandler, ListModelsHandler, GetChatHandler,
  ],
  exports: [AiConnectionsService, AiBoardService],
})
export class AiModule {}
