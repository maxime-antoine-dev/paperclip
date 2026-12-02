import { Column, Entity, PrimaryColumn } from 'typeorm';

/** The project's share link. At most one live link per project. */
@Entity({ name: 'share_link' })
export class ShareLinkEntity {
  @PrimaryColumn('text')
  id!: string;

  @Column('text', { name: 'project_id' })
  projectId!: string;

  @Column('text')
  token!: string;

  @Column('text')
  role!: 'editor' | 'viewer';

  @Column('text', { name: 'created_by' })
  createdBy!: string;

  @Column('text', { name: 'created_at' })
  createdAt!: string;

  @Column('text', { name: 'revoked_at', nullable: true })
  revokedAt!: string | null;
}
