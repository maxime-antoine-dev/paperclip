import { Column, Entity, PrimaryColumn } from 'typeorm';
import type { Audience } from '@paperclip/core/publishing';

/**
 * A project's piece, published (lot 9). `id` is the public part of the address
 * (/a/<id>-<slug>), random and unrelated to the project's id. `snapshot` is the piece as
 * published (core's Snapshot, as JSON), null once unpublished: the row stays so the address
 * stays. `version` counts publishes and names the folder of its files, under
 * DATA_DIR/published/<id>/<version>/.
 */
@Entity({ name: 'publication' })
export class PublicationEntity {
  @PrimaryColumn('text')
  id!: string;

  @Column('text', { name: 'project_id' })
  projectId!: string;

  /** Who published it last: the project's owner. */
  @Column('text', { name: 'owner_id' })
  ownerId!: string;

  /** From the title at the first publish; the address resolves by id, so a new title does not break it. */
  @Column('text')
  slug!: string;

  /** The project's title when published: a rename since makes the status say it changed. */
  @Column('text')
  title!: string;

  /** "link" or "public", checked in code (lot 5 adds "friends"). */
  @Column('text')
  audience!: Audience;

  @Column('text', { nullable: true })
  snapshot!: string | null;

  /** The board's version when it was published: the status says when the board has changed since. */
  @Column('integer', { name: 'board_version' })
  boardVersion!: number;

  @Column('integer')
  version!: number;

  /** The first publish. */
  @Column('text', { name: 'published_at' })
  publishedAt!: string;

  /** The last publish (or republish). */
  @Column('text', { name: 'updated_at' })
  updatedAt!: string;

  @Column('text', { name: 'unpublished_at', nullable: true })
  unpublishedAt!: string | null;
}
