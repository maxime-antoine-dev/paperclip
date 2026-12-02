import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * One message of the chat a person has with an AI about a project (lot 3). Only the text is
 * kept: tool calls and the AI's reasoning live for one answer, so a later question replays
 * nothing an AI provider could refuse to read back.
 */
@Entity({ name: 'ai_message' })
export class AiMessageEntity {
  @PrimaryColumn('text')
  id!: string;

  @Column('text', { name: 'project_id' })
  projectId!: string;

  @Column('text', { name: 'user_id' })
  userId!: string;

  @Column('text')
  role!: 'user' | 'assistant';

  @Column('text')
  text!: string;

  /** For an answer: the AI that gave it (an Actor, as JSON). */
  @Column('text', { nullable: true })
  actor!: string | null;

  /** For an answer that stopped early: why ("refused", "limit", "error: ..."). */
  @Column('text', { nullable: true })
  stop!: string | null;

  @Column('text', { name: 'created_at' })
  createdAt!: string;
}
