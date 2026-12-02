import { Controller, Get } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import { ApiOkResponse, ApiOperation, ApiProperty, ApiServiceUnavailableResponse, ApiTags } from '@nestjs/swagger';
import { ErrorDto } from '../common/dto/error.dto';
import { OK, OkDto } from '../common/dto/ok.dto';
import { WithoutTerms } from '../common/session/without-terms.decorator';
import { CheckReadyQuery } from './queries/check-ready/check-ready.query';
import type { Ready } from './queries/check-ready/check-ready.handler';

class ReadyDto {
  @ApiProperty({ example: true }) ok!: true;
  @ApiProperty({ type: Number, nullable: true, description: 'Bytes free on the disk that holds DATA_DIR.' }) diskFree!: number | null;
}

/** For load balancers, the Docker health check and uptime checks. */
@ApiTags('Server')
@Controller('health')
// Anyone may open it, so also someone who has not accepted the terms yet (lot 12).
@WithoutTerms()
export class HealthController {
  constructor(private readonly queries: QueryBus) {}

  /** Touches nothing, so it answers while the database is busy. */
  @ApiOperation({ summary: 'The API is up' })
  @ApiOkResponse({ type: OkDto })
  @Get()
  health(): OkDto {
    return OK;
  }

  @ApiOperation({ summary: 'The API can work: the database answers and the disk has room (for uptime checks)' })
  @ApiOkResponse({ type: ReadyDto })
  @ApiServiceUnavailableResponse({ type: ErrorDto, description: '`NOT_READY`, saying what is wrong.' })
  @Get('ready')
  ready(): Promise<Ready> {
    return this.queries.execute(new CheckReadyQuery());
  }
}
