import { Column, Entity, PrimaryColumn } from 'typeorm';

/** A suspended account (lot 7): it cannot sign in until the operator lifts it. */
@Entity({ name: 'account_suspension' })
export class AccountSuspensionEntity {
  @PrimaryColumn('text', { name: 'user_id' })
  userId!: string;

  @Column('text', { default: '' })
  reason!: string;

  @Column('text', { name: 'created_at' })
  createdAt!: string;

  @Column('text', { name: 'created_by', nullable: true })
  createdBy!: string | null;
}
