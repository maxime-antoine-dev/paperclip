import { Module } from '@nestjs/common';
import { ProjectsModule } from '../projects/projects.module';
import { BoardController } from './board.controller';
import { BoardService } from './board.service';
import { ApplyOpsHandler } from './commands/apply-ops/apply-ops.handler';
import { SetPresenceHandler } from './commands/set-presence/set-presence.handler';
import { LiveEventsController } from './live-events.controller';
import { PresenceController } from './presence.controller';
import { GetBoardVersionHandler } from './queries/get-board-version/get-board-version.handler';
import { GetOpsHandler } from './queries/get-ops/get-ops.handler';

@Module({
  imports: [ProjectsModule],
  controllers: [BoardController, LiveEventsController, PresenceController],
  providers: [BoardService, ApplyOpsHandler, GetOpsHandler, GetBoardVersionHandler, SetPresenceHandler],
  exports: [BoardService],
})
export class BoardModule {}
