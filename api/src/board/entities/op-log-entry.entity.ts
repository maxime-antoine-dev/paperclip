import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * One applied change to a board, in order. `(project_id, version)` is the primary key and
 * `(project_id, op_id)` is unique, so the same change can never be logged twice.
 */
@Entity({ name: 'op_log' })
export class OpLogEntryEntity {
  @PrimaryColumn('text', { name: 'project_id' })
  projectId!: string;

  @PrimaryColumn('integer')
  version!: number;

  @Column('text', { name: 'op_id' })
  opId!: string;

  /** The normalized Op, as JSON. */
  @Column('text')
  op!: string;

  /** The Actor, as JSON. */
  @Column('text')
  actor!: string;

  @Column('text', { name: 'user_id', nullable: true })
  userId!: string | null;

  @Column('text')
  at!: string;
}
