import { Module } from '@nestjs/common';
import { AiModule } from '../ai/ai.module';
import { PublicFetch } from '../common/fetch/public-fetch';
import { ProjectsModule } from '../projects/projects.module';
import { SourcesModule } from '../sources/sources.module';
import { WritingModule } from '../writing/writing.module';
import { AppRunsController } from './app-runs.controller';
import { AppsController } from './apps.controller';
import { AddDatasetHandler } from './commands/add-dataset/add-dataset.handler';
import { AddImageHandler } from './commands/add-image/add-image.handler';
import { ChangeBoardHandler } from './commands/change-board/change-board.handler';
import { DisconnectAppHandler } from './commands/disconnect-app/disconnect-app.handler';
import { FinishRequestHandler } from './commands/finish-request/finish-request.handler';
import { ForgetAppRunsHandler } from './commands/forget-app-runs/forget-app-runs.handler';
import { MakeChartHandler } from './commands/make-chart/make-chart.handler';
import { UndoAppRunsHandler } from './commands/undo-app-runs/undo-app-runs.handler';
import { DatasetReader } from './dataset-reader.service';
import { McpServerService } from './mcp-server.service';
import { GetAppUserHandler } from './queries/get-app-user/get-app-user.handler';
import { ListAppsHandler } from './queries/list-apps/list-apps.handler';
import { ListRequestsHandler } from './queries/list-requests/list-requests.handler';
import { ReadDatasetHandler } from './queries/read-dataset/read-dataset.handler';
import { ReadLayoutHandler } from './queries/read-layout/read-layout.handler';
import { ReadPieceHandler } from './queries/read-piece/read-piece.handler';
import { ReadSourceHandler } from './queries/read-source/read-source.handler';
import { WritingBriefHandler } from './queries/writing-brief/writing-brief.handler';
import { ReadBoardHandler } from './queries/read-board/read-board.handler';
import { SearchLibraryHandler } from './queries/search-library/search-library.handler';

/** AI apps connected over MCP (lot 3): the tools they get, and the apps you connected. */
@Module({
  imports: [ProjectsModule, AiModule, SourcesModule, WritingModule],
  controllers: [AppsController, AppRunsController],
  providers: [
    McpServerService, PublicFetch, DatasetReader,
    AddDatasetHandler, AddImageHandler, ChangeBoardHandler, DisconnectAppHandler, FinishRequestHandler, ForgetAppRunsHandler, MakeChartHandler, UndoAppRunsHandler,
    GetAppUserHandler, ListAppsHandler, ListRequestsHandler, ReadBoardHandler, ReadDatasetHandler, ReadLayoutHandler, ReadPieceHandler, ReadSourceHandler, SearchLibraryHandler, WritingBriefHandler,
  ],
  exports: [McpServerService],
})
export class McpModule {}
