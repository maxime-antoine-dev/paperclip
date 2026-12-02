import { Column, Entity, PrimaryColumn } from 'typeorm';
import type { Role } from '@paperclip/core/model';

/** Who can open a project, and as what. The owner has a row too. */
@Entity({ name: 'project_member' })
export class ProjectMemberEntity {
  @PrimaryColumn('text', { name: 'project_id' })
  projectId!: string;

  @PrimaryColumn('text', { name: 'user_id' })
  userId!: string;

  @Column('text')
  role!: Role;

  /** Set when the person joined through the share link: turning the link off removes them. */
  @Column('text', { name: 'via_link_id', nullable: true })
  viaLinkId!: string | null;

  @Column('text', { name: 'created_at' })
  createdAt!: string;
}
