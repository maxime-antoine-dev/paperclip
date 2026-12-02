import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { Audience } from '@paperclip/core/publishing';

export type PublicationStatus = {
  /** Publishing is on for this server (PUBLISHING=on). */
  enabled: boolean;
  /** You own the project and publishing is on. */
  canPublish: boolean;
  publication: null | {
    url: string;
    audience: Audience;
    /** False once unpublished: the address answers 410 until it is published again. */
    live: boolean;
    /** The operator removed it after a report (lot 7): it cannot be published again until they restore it. */
    removed: boolean;
    publishedAt: string;
    updatedAt: string;
    unpublishedAt: string | null;
    /** The board changed since it was published. */
    stale: boolean;
  };
  privateSources: { id: string; title: string }[];
};

class PublicationDto {
  @ApiProperty({ description: 'The public address: <APP_URL>/a/<id>-<slug>.' }) url!: string;
  @ApiProperty({ enum: ['link', 'public', 'friends'] }) audience!: string;
  @ApiProperty({ description: 'False once unpublished: the address answers 410 until it is published again.' }) live!: boolean;
  @ApiProperty({ description: 'The operator removed it after a report: it cannot be published again until they restore it.' }) removed!: boolean;
  @ApiProperty() publishedAt!: string;
  @ApiProperty() updatedAt!: string;
  @ApiProperty({ type: String, nullable: true }) unpublishedAt!: string | null;
  @ApiProperty({ description: 'The board changed since it was published.' }) stale!: boolean;
}

class PrivateSourceDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
}

export class PublicationStatusDto {
  @ApiProperty({ description: 'Publishing to strangers is on for this server (PUBLISHING=on): the link and public audiences.' }) enabled!: boolean;
  @ApiProperty({ description: 'You own the project: you publish it (for friends at least, lot 5).' }) canPublish!: boolean;
  @ApiProperty({ type: PublicationDto, nullable: true }) publication!: PublicationDto | null;
  @ApiProperty({
    type: [PrivateSourceDto],
    description: 'Sources the piece cites that are hidden from friends: publishing shows their citation to everyone. Listed for the owner only.',
  })
  privateSources!: PrivateSourceDto[];
}

class PublishedColumnDto {
  @ApiProperty() name!: string;
  @ApiProperty({ enum: ['number', 'date', 'category', 'text'] }) type!: string;
}

class PublishedTableDto {
  @ApiProperty({ type: [PublishedColumnDto] }) columns!: PublishedColumnDto[];
  @ApiProperty({ type: 'array', items: { type: 'array', items: {} }, description: 'Cells: text, a number or null.' }) rows!: unknown[][];
}

class PublishedChartDto {
  @ApiProperty() capsuleId!: string;
  @ApiProperty({ type: PublishedTableDto, description: 'The table after the chart\'s steps. Only the columns the chart draws are kept.' })
  table!: PublishedTableDto;
  @ApiPropertyOptional({ type: String, nullable: true, description: 'The chart as a PNG, base64: the picture without scripts and in link previews.' })
  still?: string | null;
}

export class PublishDto {
  @ApiProperty({ enum: ['link', 'public', 'friends'], description: 'link: anyone with the address, not listed by search engines. public: listed. friends (lot 5): your friends, signed in.' })
  audience!: string;
  @ApiProperty({ type: [PublishedChartDto], description: 'Each chart of the piece, drawn by the browser.' })
  charts!: PublishedChartDto[];
  @ApiProperty({ description: 'The version of the board the charts were drawn from. The server publishes only from that version (else PUBLISHING_BUSY).' })
  boardVersion!: number;
}

export class ArticleAuthorDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
}

export class FriendArticleDto {
  @ApiProperty() url!: string;
  @ApiProperty() title!: string;
  @ApiProperty() description!: string;
  @ApiProperty({ type: ArticleAuthorDto }) author!: ArticleAuthorDto;
  @ApiProperty({ enum: ['public', 'friends'] }) audience!: string;
  @ApiProperty() publishedAt!: string;
  @ApiProperty() updatedAt!: string;
  @ApiProperty({ description: 'Reading time, in minutes.' }) minutes!: number;
}

export class FriendArticlesDto {
  @ApiProperty({ type: [FriendArticleDto], description: 'Newest first, at most 100.' }) articles!: FriendArticleDto[];
}
