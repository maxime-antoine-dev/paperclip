import { Body, Controller, Delete, Get, Param, Put } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { ApiBody, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Viewer } from '../common/session/session.decorators';
import type { SessionUser, Viewer as ViewerType } from '../common/session/session-user';
import { PublishCommand } from './commands/publish/publish.command';
import { UnpublishCommand } from './commands/unpublish/unpublish.command';
import { PublicationStatusDto, PublishDto, type PublicationStatus } from './dto/publication.dto';
import { GetPublicationQuery } from './queries/get-publication/get-publication.query';

/** Publishing a project's piece (lot 9). The page itself is served by the reader controller. */
@ApiTags('Publishing')
@Controller('projects/:id/publication')
export class PublishingController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @ApiOperation({ summary: 'Whether the piece is published, where, and whether the board changed since' })
  @ApiOkResponse({ type: PublicationStatusDto })
  @Get()
  status(@Param('id') id: string, @Viewer() viewer: ViewerType): Promise<PublicationStatus> {
    return this.queries.execute(new GetPublicationQuery(id, viewer));
  }

  @ApiOperation({ summary: 'Publish the piece, or publish it again at the same address (the owner)' })
  @ApiBody({ type: PublishDto })
  @ApiOkResponse({ type: PublicationStatusDto })
  @Put()
  publish(@Param('id') id: string, @CurrentUser() user: SessionUser, @Body() body: Record<string, unknown>): Promise<PublicationStatus> {
    return this.commands.execute(new PublishCommand(id, user, body));
  }

  @ApiOperation({ summary: 'Take the piece down: its address answers 410 until it is published again (the owner)' })
  @ApiOkResponse({ type: PublicationStatusDto })
  @Delete()
  unpublish(@Param('id') id: string, @CurrentUser() user: SessionUser): Promise<PublicationStatus> {
    return this.commands.execute(new UnpublishCommand(id, user));
  }
}
