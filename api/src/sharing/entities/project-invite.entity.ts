import { Column, Entity, PrimaryColumn } from 'typeorm';

/** An invitation by email. Only the hash of its token is stored; the raw token is in the email. */
@Entity({ name: 'project_invite' })
export class ProjectInviteEntity {
  @PrimaryColumn('text')
  id!: string;

  @Column('text', { name: 'project_id' })
  projectId!: string;

  @Column('text')
  email!: string;

  @Column('text')
  role!: 'editor' | 'viewer';

  @Column('text', { name: 'token_hash' })
  tokenHash!: string;

  @Column('text', { name: 'invited_by' })
  invitedBy!: string;

  @Column('text', { name: 'created_at' })
  createdAt!: string;

  @Column('text', { name: 'expires_at' })
  expiresAt!: string;

  @Column('text', { name: 'accepted_at', nullable: true })
  acceptedAt!: string | null;

  @Column('text', { name: 'accepted_by', nullable: true })
  acceptedBy!: string | null;

  @Column('text', { name: 'revoked_at', nullable: true })
  revokedAt!: string | null;
}
