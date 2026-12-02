import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { ProjectsModule } from '../projects/projects.module';
import { AppsController } from './apps.controller';
import { ChangeBoardHandler } from './commands/change-board/change-board.handler';
import { DisconnectAppHandler } from './commands/disconnect-app/disconnect-app.handler';
import { McpServerService } from './mcp-server.service';
import { GetAppUserHandler } from './queries/get-app-user/get-app-user.handler';
import { ListAppsHandler } from './queries/list-apps/list-apps.handler';
import { ReadBoardHandler } from './queries/read-board/read-board.handler';
import { SearchLibraryHandler } from './queries/search-library/search-library.handler';

/** AI apps connected over MCP (lot 3): the tools they get, and the apps you connected. */
@Module({
  imports: [ProjectsModule, AiModule],
  controllers: [AppsController],
  providers: [
    McpServerService,
    ChangeBoardHandler, DisconnectAppHandler,
    GetAppUserHandler, ListAppsHandler, ReadBoardHandler, SearchLibraryHandler,
  ],
  exports: [McpServerService],
})
export class McpModule {}
