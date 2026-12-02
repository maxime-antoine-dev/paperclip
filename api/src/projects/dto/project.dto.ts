import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { Role, StatusId, Summary } from '@paperclip/core/model';

const ROLES = ['owner', 'editor', 'viewer'];

export class CreateProjectDto {
  @ApiPropertyOptional({ description: 'Required unless importing a board file, whose title is used when this is empty.', maxLength: 160 })
  title?: string;

  @ApiPropertyOptional({ description: 'A preset id from core/writing.ts (blank, article, investigation, thesis, podcast, grant): its starting topics and writing settings. Blank when unknown.' })
  template?: string;

  @ApiPropertyOptional({ enum: ['en', 'fr', 'de', 'es', 'it', 'nl', 'pt'], description: 'The piece’s language (lot 6). Without one (or an unknown one), none is chosen: the AI follows the language of the material, and the piece reads as English.' })
  language?: string;

  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: true,
    description: 'A board file to import instead of a template: a paperclip export (version 1 or 2) or an original board.json.',
  })
  import?: unknown;
}

export class RenameProjectDto {
  @ApiProperty({ maxLength: 160 })
  title!: string;
}

export class PersonDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() email!: string;
}

export class StatusCountsDto implements Record<StatusId, number> {
  @ApiProperty() new!: number;
  @ApiProperty() todo!: number;
  @ApiProperty() progress!: number;
  @ApiProperty() ready!: number;
  @ApiProperty() written!: number;
}

export class SummaryDto implements Summary {
  @ApiProperty() capsules!: number;
  @ApiProperty({ description: 'Topics on the board, counting the built-in "No topic".' }) topics!: number;
  @ApiProperty({ type: StatusCountsDto }) byStatus!: StatusCountsDto;
  @ApiProperty({ description: 'Capsules marked to check.' }) toCheck!: number;
  @ApiProperty({ description: 'Capsules with an AI request waiting.' }) aiWaiting!: number;
}

export class ProjectListItemDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ enum: ROLES }) role!: Role;
  @ApiProperty({ type: SummaryDto, description: 'Counts shown in the list.' })
  summary!: SummaryDto;
  @ApiProperty() createdAt!: string;
  @ApiProperty() updatedAt!: string;
  @ApiProperty({ type: PersonDto }) owner!: PersonDto;
}

export class ProjectListDto {
  @ApiProperty({ type: [ProjectListItemDto] })
  projects!: ProjectListItemDto[];
}

export class ProjectRefDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
}

export class ProjectCreatedDto {
  @ApiProperty({ type: ProjectRefDto }) project!: ProjectRefDto;
  @ApiProperty({ type: [String], description: 'What the import changed or skipped. Empty for a template.' })
  warnings!: string[];
}

export class OwnerDto {
  @ApiProperty() name!: string;
  @ApiProperty() email!: string;
}

export class ProjectHeaderDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ enum: ROLES }) role!: Role;
  @ApiProperty({ type: OwnerDto, nullable: true }) owner!: OwnerDto | null;
  @ApiProperty() updatedAt!: string;
}

export class ProjectDetailDto {
  @ApiProperty({ type: ProjectHeaderDto }) project!: ProjectHeaderDto;
  @ApiProperty({ type: 'object', additionalProperties: true, description: 'The board (core Board).' })
  board!: Record<string, unknown>;
  @ApiProperty({ description: 'The version of the board: how many changes the log holds.' })
  version!: number;
}
