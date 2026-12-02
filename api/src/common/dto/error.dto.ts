import { ApiProperty } from '@nestjs/swagger';
import { ERROR_CODES, type ErrorCode } from '../api-error';

/** Every error response. docs/API.md lists the codes. */
export class ErrorDto {
  @ApiProperty({ description: 'A sentence for people. Clients show it, and never branch on it.' })
  error!: string;

  @ApiProperty({ enum: Object.keys(ERROR_CODES), description: 'A stable code for clients to branch on.' })
  code!: ErrorCode;
}
