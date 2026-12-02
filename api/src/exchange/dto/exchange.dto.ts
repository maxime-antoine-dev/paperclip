import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ImportTargetDto {
  @ApiProperty({ enum: ['library', 'project', 'new-project'] }) kind!: string;
  @ApiPropertyOptional({ description: 'kind "project"' }) projectId?: string;
  @ApiPropertyOptional({ description: 'kind "project": where capsules without a topic of their own go' }) topicId?: string;
  @ApiPropertyOptional({ description: 'kind "new-project"' }) title?: string;
}

export class ImportSourceItemDto {
  @ApiProperty({ description: 'Ties capsules to this source within the request.' }) key!: string;
  @ApiPropertyOptional({ type: String, nullable: true, description: 'The id of a source already in your library, to use instead of a new one.' })
  use?: string | null;
  @ApiPropertyOptional({ type: 'object', additionalProperties: true, description: 'The source fields (core SourceFields).' })
  fields?: Record<string, unknown>;
}

export class ImportTopicItemDto {
  @ApiProperty() key!: string;
  @ApiProperty() title!: string;
  @ApiPropertyOptional() blurb?: string;
}

export class ImportCapsuleItemDto {
  @ApiProperty() title!: string;
  @ApiProperty({ description: 'A capsule kind id from core.' }) type!: string;
  @ApiPropertyOptional() detail?: string;
  @ApiPropertyOptional() locator?: string;
  @ApiPropertyOptional({ type: String, nullable: true, description: 'The key of a source in this request.' }) source?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true, description: 'The key of a topic in this request.' }) topic?: string | null;
}

/** docs/import-format.md describes the files the preview reads; this is what it sends once the person has chosen. */
export class ApplyImportDto {
  @ApiProperty({ type: ImportTargetDto }) target!: ImportTargetDto;
  @ApiPropertyOptional({ description: 'Mark everything imported "to check".' }) markToCheck?: boolean;
  @ApiPropertyOptional({ type: [ImportSourceItemDto] }) sources?: ImportSourceItemDto[];
  @ApiPropertyOptional({ type: [ImportTopicItemDto] }) topics?: ImportTopicItemDto[];
  @ApiPropertyOptional({ type: [ImportCapsuleItemDto] }) capsules?: ImportCapsuleItemDto[];
}

export class ImportResultDto {
  @ApiProperty() sourcesAdded!: number;
  @ApiProperty() sourcesReused!: number;
  @ApiProperty() topicsAdded!: number;
  @ApiProperty() capsulesAdded!: number;
  @ApiProperty({ type: String, nullable: true }) projectId!: string | null;
}

export class LibraryExportQueryDto {
  @ApiPropertyOptional({ description: 'Source ids separated by commas. All of the library when empty.' }) ids?: string;
}
