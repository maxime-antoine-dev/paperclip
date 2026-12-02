import { Column, Entity, PrimaryColumn } from 'typeorm';
import type { SourceKindId, Visibility } from '@paperclip/core/sources';

/**
 * A source in someone's library (lot 2). Its document, if any, is on disk under
 * DATA_DIR/sources/<owner id>/<source id>. `authors` and `tags` are JSON arrays.
 */
@Entity({ name: 'source' })
export class SourceEntity {
  @PrimaryColumn('text')
  id!: string;

  @Column('text', { name: 'owner_id' })
  ownerId!: string;

  @Column('text')
  kind!: SourceKindId;

  @Column('integer', { name: 'kind_unsure', default: 0 })
  kindUnsure!: number;

  @Column('text', { default: '' })
  title!: string;

  @Column('text', { default: '[]' })
  authors!: string;

  @Column('integer', { nullable: true })
  year!: number | null;

  @Column('text', { name: 'published_in', default: '' })
  publishedIn!: string;

  @Column('text', { default: '' })
  publisher!: string;

  @Column('text', { default: '' })
  doi!: string;

  @Column('text', { default: '' })
  isbn!: string;

  @Column('text', { default: '' })
  url!: string;

  @Column('text', { default: '' })
  accessed!: string;

  @Column('text', { default: '' })
  pages!: string;

  @Column('text', { default: '[]' })
  tags!: string;

  @Column('text', { default: '' })
  note!: string;

  @Column('text', { name: 'to_check', default: '' })
  toCheck!: string;

  @Column('text', { default: 'friends' })
  visibility!: Visibility;

  @Column('text', { name: 'file_name', nullable: true })
  fileName!: string | null;

  @Column('text', { name: 'file_mime', nullable: true })
  fileMime!: string | null;

  @Column('integer', { name: 'file_size', nullable: true })
  fileSize!: number | null;

  @Column('text', { name: 'file_hash', nullable: true })
  fileHash!: string | null;

  /** Lot 5: the friend's name when this source was copied from their library; null otherwise. */
  @Column('text', { name: 'copied_from', nullable: true })
  copiedFrom!: string | null;

  @Column('text', { name: 'created_at' })
  createdAt!: string;

  @Column('text', { name: 'updated_at' })
  updatedAt!: string;
}
