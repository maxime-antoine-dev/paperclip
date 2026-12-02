import { ApiProperty } from '@nestjs/swagger';

export class SearchProjectDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
}

export class SearchCapsuleDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ description: 'The kind, from core/model.ts.' }) type!: string;
  @ApiProperty({ description: 'The status, from core/model.ts.' }) status!: string;
  @ApiProperty({ type: [String] }) tags!: string[];
  @ApiProperty({ type: String, nullable: true, description: 'A year, a month or a day.' }) date!: string | null;
  @ApiProperty({ description: 'The title of its topic.' }) topic!: string;
}

export class SearchHitDto {
  @ApiProperty({ type: SearchProjectDto }) project!: SearchProjectDto;
  @ApiProperty({ type: SearchCapsuleDto }) capsule!: SearchCapsuleDto;
  @ApiProperty({ description: 'A few words of its text or detail.' }) snippet!: string;
}

export class SearchResultDto {
  @ApiProperty({ type: [SearchHitDto], description: 'At most 100, most recently changed project first, in board order.' }) hits!: SearchHitDto[];
  @ApiProperty({ description: 'There were more hits than answered.' }) more!: boolean;
}
