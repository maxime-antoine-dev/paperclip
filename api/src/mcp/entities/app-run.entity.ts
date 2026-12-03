import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * One call of an AI app that changed a board (lot 30): what it changed, in words, and what
 * it touched before and after (core's `RunShot`), so the person can undo it from the
 * activity. Kept `PURGE_AFTER_DAYS` (`npm run purge`); undoing it once marks it undone.
 */
@Entity('app_run')
export class AppRunEntity {
  /** The batch id its changes were logged with: `mcp_…`, before the `:` of each op id. */
  @PrimaryColumn('text')
  id!: string;

  @Column('text', { name: 'project_id' })
  projectId!: string;

  /** The person the app acted as. */
  @Column('text', { name: 'user_id' })
  userId!: string;

  @Column('text', { name: 'app_id' })
  appId!: string;

  @Column('text', { name: 'app_name' })
  appName!: string;

  /** The changes applied, in words (JSON list). */
  @Column('text')
  lines!: string;

  /** core's RunShot, as JSON. */
  @Column('text')
  shot!: string;

  @Column('text', { name: 'created_at' })
  createdAt!: string;

  @Column('text', { name: 'undone_at', nullable: true })
  undoneAt!: string | null;

  @Column('text', { name: 'undone_by', nullable: true })
  undoneBy!: string | null;
}
