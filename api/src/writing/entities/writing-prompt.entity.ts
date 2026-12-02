import { Column, Entity, PrimaryColumn } from 'typeorm';
import type { PromptAnswer } from '@paperclip/core/prompts';

/**
 * A writing prompt someone wrote (lot 4). Private to its owner, or shared with a project
 * (`projectId`), whose members can then run it; only its owner changes it. The built-in
 * prompts are in core, not here.
 */
@Entity({ name: 'writing_prompt' })
export class WritingPromptEntity {
  @PrimaryColumn('text')
  id!: string;

  @Column('text', { name: 'owner_id' })
  ownerId!: string;

  /** The project it is shared with, or null when private. Set to null if the project is removed. */
  @Column('text', { name: 'project_id', nullable: true })
  projectId!: string | null;

  @Column('text')
  name!: string;

  @Column('text')
  body!: string;

  /** Where it is offered, as a JSON list of `block`, `topic` and `piece`. */
  @Column('text')
  scope!: string;

  @Column('text')
  answers!: PromptAnswer;

  @Column('text', { name: 'created_at' })
  createdAt!: string;

  @Column('text', { name: 'updated_at' })
  updatedAt!: string;
}
