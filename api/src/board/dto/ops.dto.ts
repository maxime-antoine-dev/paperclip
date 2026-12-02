import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { Allow, ArrayMaxSize, ArrayNotEmpty, IsArray, IsString, Length, ValidateNested } from 'class-validator';
import { LIMITS } from '@paperclip/core/model';

export class OpEnvelopeDto {
  @ApiProperty({ description: 'Chosen by the client, unique per project: a retry with the same id is not applied twice.', maxLength: 80 })
  @IsString({ message: 'Every change needs an id.' })
  @Length(1, 80, { message: 'Every change needs an id.' })
  id!: string;

  @ApiProperty({ type: 'object', additionalProperties: true, description: 'The change (core Op), checked by core.' })
  @Allow()
  op!: unknown;
}

export class ApplyOpsDto {
  @ApiPropertyOptional({ type: 'integer', nullable: true, description: 'The version the client has. Its missing changes come back in `entries`.' })
  @Allow()
  since?: unknown;

  @ApiProperty({ type: [OpEnvelopeDto], maxItems: LIMITS.opsPerRequest })
  @IsArray({ message: 'No changes sent.' })
  @ArrayNotEmpty({ message: 'No changes sent.' })
  @ArrayMaxSize(LIMITS.opsPerRequest, { message: `At most ${LIMITS.opsPerRequest} changes per request.` })
  @ValidateNested({ each: true })
  @Type(() => OpEnvelopeDto)
  ops!: OpEnvelopeDto[];
}

export class OpResultDto {
  @ApiProperty() opId!: string;
  @ApiProperty() ok!: boolean;
  @ApiPropertyOptional({ description: 'The version this change made, when it changed the board.' }) version?: number;
  @ApiPropertyOptional({ description: 'Why the change was refused.' }) error?: string;
}

export class LoggedOpDto {
  @ApiProperty() version!: number;
  @ApiProperty({ type: 'object', additionalProperties: true, description: 'core Op' }) op!: Record<string, unknown>;
  @ApiProperty({ type: 'object', additionalProperties: true, description: 'core Actor' }) by!: Record<string, unknown>;
  @ApiProperty() at!: string;
}

export class OpsSinceDto {
  @ApiProperty() version!: number;
  @ApiPropertyOptional({ description: 'True when the client is too far behind and must reload the board.' }) reset?: true;
  @ApiPropertyOptional({ type: [LoggedOpDto] }) entries?: LoggedOpDto[];
}

export class AppliedOpsDto extends OpsSinceDto {
  @ApiProperty({ type: [OpResultDto] }) results!: OpResultDto[];
}

export class OpsQueryDto {
  @ApiPropertyOptional({ type: 'integer', minimum: 0, description: 'The version the client has.' })
  @Allow()
  since?: string;
}
