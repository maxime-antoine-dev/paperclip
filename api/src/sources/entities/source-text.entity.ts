import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * The text of a source's document (lot 33), read when it is stored: its pages (a PDF),
 * parts (Word, OpenDocument, text) or chapters (EPUB), or why there is none. Each page is
 * also in the full-text index `source_text_index` (SQLite FTS5, no entity), which a trigger
 * empties when the row goes. Goes with its source; replaced when the document is.
 */
@Entity('source_text')
export class SourceTextEntity {
  @PrimaryColumn('text', { name: 'source_id' })
  sourceId!: string;

  /** The source's owner, whose library search finds it. */
  @Column('text', { name: 'owner_id' })
  ownerId!: string;

  /** The document it was read from: a replaced document is read again. */
  @Column('text', { name: 'file_hash' })
  fileHash!: string;

  @Column('text')
  status!: 'ok' | 'empty' | 'unsupported' | 'failed';

  /** Why there is no text, for the person and for AI apps. */
  @Column('text', { default: '' })
  reason!: string;

  @Column('text', { default: 'page' })
  unit!: 'page' | 'part' | 'chapter';

  /** The pages' text, as a JSON list. */
  @Column('text', { default: '[]' })
  pages!: string;

  @Column('integer', { default: 0 })
  chars!: number;

  @Column('text', { name: 'read_at' })
  readAt!: string;
}
