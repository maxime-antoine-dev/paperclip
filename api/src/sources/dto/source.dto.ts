import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SOURCE_KINDS } from '@paperclip/core/sources';

const KINDS = SOURCE_KINDS.map((k) => k.id);

export class SourceFileDto {
  @ApiProperty() name!: string;
  @ApiProperty() mime!: string;
  @ApiProperty() size!: number;
}

/** The fields of a source, as the library editor sends them. Checked by core (cleanSourceFields). */
export class SourceFieldsDto {
  @ApiPropertyOptional({ enum: KINDS }) kind?: string;
  @ApiPropertyOptional({ description: 'True when the kind was guessed and nobody confirmed it.' }) kindUnsure?: boolean;
  @ApiPropertyOptional() title?: string;
  @ApiPropertyOptional({ type: [String] }) authors?: string[];
  @ApiPropertyOptional({ type: Number, nullable: true }) year?: number | null;
  @ApiPropertyOptional() publishedIn?: string;
  @ApiPropertyOptional() publisher?: string;
  @ApiPropertyOptional() doi?: string;
  @ApiPropertyOptional() isbn?: string;
  @ApiPropertyOptional() url?: string;
  @ApiPropertyOptional({ description: 'The day a web page was read, YYYY-MM-DD.' }) accessed?: string;
  @ApiPropertyOptional() pages?: string;
  @ApiPropertyOptional({ type: [String], description: 'A list, or one string separated by commas.' }) tags?: string[];
  @ApiPropertyOptional({ description: "The owner's own note. Never shown to others." }) note?: string;
  @ApiPropertyOptional({ description: 'What is left to check about this source.' }) check?: string;
  @ApiPropertyOptional({ enum: ['friends', 'private'] }) visibility?: string;
}

export class SourceDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: KINDS }) kind!: string;
  @ApiProperty() kindUnsure!: boolean;
  @ApiProperty() title!: string;
  @ApiProperty({ type: [String] }) authors!: string[];
  @ApiProperty({ type: Number, nullable: true }) year!: number | null;
  @ApiProperty() publishedIn!: string;
  @ApiProperty() publisher!: string;
  @ApiProperty() doi!: string;
  @ApiProperty() isbn!: string;
  @ApiProperty() url!: string;
  @ApiProperty() accessed!: string;
  @ApiProperty() pages!: string;
  @ApiProperty({ type: [String] }) tags!: string[];
  @ApiProperty() note!: string;
  @ApiProperty() check!: string;
  @ApiProperty({ enum: ['friends', 'private'] }) visibility!: string;
  @ApiProperty({ type: SourceFileDto, nullable: true }) file!: SourceFileDto | null;
  @ApiProperty() createdAt!: string;
  @ApiProperty() updatedAt!: string;
  @ApiPropertyOptional({ description: "Lot 5: the friend whose library it was copied from (their name then). Absent otherwise." })
  copiedFrom?: string;
}

export class CitingProjectDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
}

export class LibrarySourceDto extends SourceDto {
  @ApiProperty({ type: [CitingProjectDto], description: 'Projects you can open whose capsules cite it.' })
  projects!: CitingProjectDto[];
}

export class LibraryDto {
  @ApiProperty({ type: [LibrarySourceDto] }) sources!: LibrarySourceDto[];
}

export class SourceOwnerDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
}

/** A source as project members see it: the citation, without the owner's note, check or visibility. */
export class ProjectSourceDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: KINDS }) kind!: string;
  @ApiProperty() kindUnsure!: boolean;
  @ApiProperty() title!: string;
  @ApiProperty({ type: [String] }) authors!: string[];
  @ApiProperty({ type: Number, nullable: true }) year!: number | null;
  @ApiProperty() publishedIn!: string;
  @ApiProperty() publisher!: string;
  @ApiProperty() doi!: string;
  @ApiProperty() isbn!: string;
  @ApiProperty() url!: string;
  @ApiProperty() accessed!: string;
  @ApiProperty() pages!: string;
  @ApiProperty({ type: [String] }) tags!: string[];
  @ApiProperty({ type: SourceFileDto, nullable: true }) file!: SourceFileDto | null;
  @ApiProperty() createdAt!: string;
  @ApiProperty() updatedAt!: string;
  @ApiProperty({ type: SourceOwnerDto }) owner!: SourceOwnerDto;
}

export class FriendSourceDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: KINDS }) kind!: string;
  @ApiProperty() kindUnsure!: boolean;
  @ApiProperty() title!: string;
  @ApiProperty({ type: [String] }) authors!: string[];
  @ApiProperty({ type: Number, nullable: true }) year!: number | null;
  @ApiProperty() publishedIn!: string;
  @ApiProperty() publisher!: string;
  @ApiProperty() doi!: string;
  @ApiProperty() isbn!: string;
  @ApiProperty() url!: string;
  @ApiProperty() accessed!: string;
  @ApiProperty() pages!: string;
  @ApiProperty({ type: [String] }) tags!: string[];
  @ApiProperty() createdAt!: string;
  @ApiProperty() updatedAt!: string;
  @ApiProperty({ type: SourceOwnerDto }) owner!: SourceOwnerDto;
}

export class FriendSourcesDto {
  @ApiProperty({ type: [FriendSourceDto], description: 'Newest first.' }) sources!: FriendSourceDto[];
}

export class ProjectSourcesDto {
  @ApiProperty({ type: [ProjectSourceDto] }) sources!: ProjectSourceDto[];
}

export class AddSourceDto {
  @ApiPropertyOptional({
    type: SourceFieldsDto,
    description: 'As JSON: the fields. As a form: the fields as JSON text, next to the `file` field.',
  })
  source?: SourceFieldsDto | string;

  @ApiPropertyOptional({
    oneOf: [{ type: 'boolean' }, { type: 'string', enum: ['true', 'false'] }],
    description: 'Return a source you already have (same DOI, ISBN, link or identical file) instead of a copy. In a form: "true".',
  })
  reuse?: boolean | string;

  @ApiPropertyOptional({ type: 'string', format: 'binary', description: 'In a form only: the document.' })
  file?: unknown;
}

export class SourceResultDto {
  @ApiProperty({ type: SourceDto }) source!: SourceDto;
}

export class AddedSourceDto extends SourceResultDto {
  @ApiProperty({ description: 'True when an existing source was returned instead of a new one (status 200 rather than 201).' })
  reused!: boolean;
}

export class UpdateSourceDto extends SourceFieldsDto {
  @ApiPropertyOptional({ type: SourceFieldsDto, description: 'The same fields, nested. Either form is accepted.' })
  source?: SourceFieldsDto;
}

export class DocumentFormDto {
  @ApiProperty({ type: 'string', format: 'binary' }) file!: unknown;
}

/** Lot 33: where the text of a source's document stands. */
export class SourceTextDto {
  @ApiProperty({ enum: ['ok', 'empty', 'unsupported', 'failed', 'reading', 'none'], description: '`reading`: not read yet; `none`: no document.' }) status!: string;
  @ApiProperty({ description: 'Why there is no text, when there is none.' }) reason!: string;
  @ApiProperty({ enum: ['page', 'part', 'chapter'], description: 'What its pages are: PDF pages, parts of a text, EPUB chapters.' }) unit!: string;
  @ApiProperty() pages!: number;
  @ApiProperty() chars!: number;
}

export class TextHitDto {
  @ApiProperty() sourceId!: string;
  @ApiProperty({ description: 'From 1.' }) page!: number;
  @ApiProperty({ enum: ['page', 'part', 'chapter'] }) unit!: string;
  @ApiProperty({ description: 'The words around, the ones found between \u0002 and \u0003.' }) passage!: string;
}

export class TextSearchDto {
  @ApiProperty({ type: [TextHitDto], description: 'One per source, best first, at most 30.' }) hits!: TextHitDto[];
}
