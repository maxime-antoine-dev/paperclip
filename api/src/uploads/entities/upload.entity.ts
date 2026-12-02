import { Column, Entity, PrimaryColumn } from 'typeorm';

/** An image uploaded to a project. The bytes are on disk under DATA_DIR/uploads/<project id>/<id>. */
@Entity({ name: 'upload' })
export class UploadEntity {
  @PrimaryColumn('text')
  id!: string;

  @Column('text', { name: 'project_id' })
  projectId!: string;

  @Column('text', { name: 'user_id', nullable: true })
  userId!: string | null;

  @Column('text')
  name!: string;

  @Column('text')
  mime!: string;

  @Column('integer')
  size!: number;

  @Column('text', { name: 'created_at' })
  createdAt!: string;
}
