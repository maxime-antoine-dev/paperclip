import { Body, Controller, HttpCode, Param, Put } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { OK, OkDto } from '../common/dto/ok.dto';
import { Viewer } from '../common/session/session.decorators';
import type { Viewer as ViewerType } from '../common/session/session-user';
import { SetPresenceCommand } from './commands/set-presence/set-presence.command';
import { PresenceDto } from './dto/presence.dto';

/** Presence (lot 5): which capsule you have open. Who is on the board comes over the live events. */
@ApiTags('Board')
@Controller('projects/:id/presence')
export class PresenceController {
  constructor(private readonly commands: CommandBus) {}

  @ApiOperation({ summary: 'Say which capsule you have open, on one of your live streams (signed in)' })
  @ApiOkResponse({ type: OkDto })
  @Put()
  @HttpCode(200)
  async set(@Param('id') id: string, @Viewer() viewer: ViewerType, @Body() dto: PresenceDto): Promise<OkDto> {
    await this.commands.execute(new SetPresenceCommand(id, viewer, dto.connection, dto.capsuleId, dto.view));
    return OK;
  }
}
