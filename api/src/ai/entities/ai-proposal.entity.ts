import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * Changes to a board that an AI proposed and a person accepts or rejects (lot 3). The ops
 * are stored normalized, ids filled in, so accepting applies exactly what was shown. Lot 8
 * reuses proposals for chart settings.
 */
@Entity({ name: 'ai_proposal' })
export class AiProposalEntity {
  @PrimaryColumn('text')
  id!: string;

  @Column('text', { name: 'project_id' })
  projectId!: string;

  /** The person the AI proposed them to, the only one who may decide. */
  @Column('text', { name: 'user_id' })
  userId!: string;

  /** The chat answer that made it, if any. */
  @Column('text', { name: 'message_id', nullable: true })
  messageId!: string | null;

  /** The AI, as an Actor (JSON): accepted changes are credited to it. */
  @Column('text')
  actor!: string;

  @Column('text')
  summary!: string;

  /** The normalized ops, as JSON. */
  @Column('text')
  ops!: string;

  /** Each change in plain words, as JSON, written when proposed. */
  @Column('text')
  lines!: string;

  @Column('text')
  status!: 'pending' | 'accepted' | 'rejected';

  /** After accepting: the changes that could not be applied, as JSON (["Change 2: ..."]). */
  @Column('text', { nullable: true })
  problems!: string | null;

  @Column('text', { name: 'created_at' })
  createdAt!: string;

  @Column('text', { name: 'decided_at', nullable: true })
  decidedAt!: string | null;
}
