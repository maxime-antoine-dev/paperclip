import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * Better Auth's account table, read here for names and emails. Better Auth creates and
 * writes it (its own migrator, its own connection), so TypeORM never synchronizes it and
 * paperclip's code never writes to it.
 */
@Entity({ name: 'user', synchronize: false })
export class UserEntity {
  @PrimaryColumn('text')
  id!: string;

  @Column('text')
  name!: string;

  @Column('text')
  email!: string;

  @Column('integer', { name: 'emailVerified' })
  emailVerified!: number;

  @Column('text', { nullable: true })
  image!: string | null;
}
