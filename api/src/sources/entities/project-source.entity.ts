import { Entity, PrimaryColumn } from 'typeorm';

/**
 * The sources a project's capsules point to. Kept in step with the board on every change,
 * so members can open what the project cites without seeing the rest of the library.
 */
@Entity({ name: 'project_source' })
export class ProjectSourceEntity {
  @PrimaryColumn('text', { name: 'project_id' })
  projectId!: string;

  @PrimaryColumn('text', { name: 'source_id' })
  sourceId!: string;
}
