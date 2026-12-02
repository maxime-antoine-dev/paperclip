import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { OK, OkDto } from '../common/dto/ok.dto';

/** For load balancers and the Docker health check. Touches nothing, so it answers while the database is busy. */
@ApiTags('Server')
@Controller('health')
export class HealthController {
  @ApiOperation({ summary: 'The API is up' })
  @ApiOkResponse({ type: OkDto })
  @Get()
  health(): OkDto {
    return OK;
  }
}
