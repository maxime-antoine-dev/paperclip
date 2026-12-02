import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { ApiCreatedResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { OkDto } from '../common/dto/ok.dto';
import { ClientIp, Viewer } from '../common/session/session.decorators';
import { WithoutTerms } from '../common/session/without-terms.decorator';
import type { Viewer as ViewerType } from '../common/session/session-user';
import { ReportPageCommand } from './commands/report-page/report-page.command';
import { ReportPageDto } from './dto/moderation.dto';

/** Reports of published pages, by anyone who reads them (lot 7). */
@ApiTags('Moderation')
@Controller('reports')
// Anyone may open it, so also someone who has not accepted the terms yet (lot 12).
@WithoutTerms()
export class ReportsController {
  constructor(private readonly commands: CommandBus) {}

  @ApiOperation({ summary: 'Report a published page to the operator (anyone; 5 an hour per address)' })
  @ApiCreatedResponse({ type: OkDto })
  @Post()
  @HttpCode(201)
  report(@ClientIp() ip: string, @Viewer() viewer: ViewerType, @Body() dto: ReportPageDto): Promise<OkDto> {
    return this.commands.execute(new ReportPageCommand(ip, viewer.user, dto));
  }
}
