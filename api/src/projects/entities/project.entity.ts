import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * A project and its board. `state` is the board as JSON, updated in place as each op is
 * applied and logged, and written only by the board's ApplyOps path (and once at creation). `summary` is the
 * small count shown in the project list.
 */
@Entity({ name: 'project' })
export class ProjectEntity {
  @PrimaryColumn('text')
  id!: string;

  @Column('text')
  title!: string;

  @Column('text', { name: 'owner_id' })
  ownerId!: string;

  @Column('text')
  state!: string;

  @Column('integer', { default: 0 })
  version!: number;

  @Column('text', { default: '{}' })
  summary!: string;

  @Column('text', { name: 'created_at' })
  createdAt!: string;

  @Column('text', { name: 'updated_at' })
  updatedAt!: string;

  /** Set when the owner deletes it: hidden at once, purged later (see STATUS.md). */
  @Column('text', { name: 'deleted_at', nullable: true })
  deletedAt!: string | null;
}
