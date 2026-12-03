import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * A comment on a capsule (lot 5), which is also a block of redact mode. Kept off the board:
 * comments are a conversation about the work, not part of it, so they are not ops, not in
 * exports and not replayed. `capsule_id` is not a foreign key; a capsule in the trash keeps
 * its comments for when it comes back.
 */
@Entity({ name: 'comment' })
export class CommentEntity {
  @PrimaryColumn('text')
  id!: string;

  @Column('text', { name: 'project_id' })
  projectId!: string;

  @Column('text', { name: 'capsule_id' })
  capsuleId!: string;

  @Column('text', { name: 'author_id' })
  authorId!: string;

  @Column('text')
  body!: string;

  @Column('text', { name: 'created_at' })
  createdAt!: string;

  /** Set when its author changed the text. */
  @Column('text', { name: 'edited_at', nullable: true })
  editedAt!: string | null;

  @Column('text', { name: 'resolved_at', nullable: true })
  resolvedAt!: string | null;

  @Column('text', { name: 'resolved_by', nullable: true })
  resolvedBy!: string | null;

  /** Lot 31: the AI app that wrote it for its author, by name; null when the person wrote it. */
  @Column('text', { nullable: true })
  via!: string | null;
}
