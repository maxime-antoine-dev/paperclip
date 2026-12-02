import { ApiProperty } from '@nestjs/swagger';

export class PresenceDto {
  @ApiProperty({ description: 'The id the live stream gave in its `hello` event.' }) connection!: string;
  @ApiProperty({ type: String, nullable: true, description: 'The capsule you have open, or null.' }) capsuleId!: string | null;
  @ApiProperty({ enum: ['board', 'write'] }) view!: string;
}
