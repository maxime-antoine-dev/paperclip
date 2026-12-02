import { Column, Entity, PrimaryColumn } from 'typeorm';

/**
 * A friend request (lot 5), waiting for its answer. It is to an address (`to_email`,
 * lowercase), which may not have an account yet, or to a person you share a project with
 * (`to_user_id`), whose address you are not shown. Exactly one of the two is set.
 */
@Entity({ name: 'friend_request' })
export class FriendRequestEntity {
  @PrimaryColumn('text')
  id!: string;

  @Column('text', { name: 'from_id' })
  fromId!: string;

  @Column('text', { name: 'to_email', nullable: true })
  toEmail!: string | null;

  @Column('text', { name: 'to_user_id', nullable: true })
  toUserId!: string | null;

  @Column('text', { name: 'created_at' })
  createdAt!: string;
}
