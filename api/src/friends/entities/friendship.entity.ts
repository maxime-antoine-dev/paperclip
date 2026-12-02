import { Column, Entity, PrimaryColumn } from 'typeorm';

/** Two friends (lot 5). Stored once, `user_a` sorting before `user_b`. */
@Entity({ name: 'friendship' })
export class FriendshipEntity {
  @PrimaryColumn('text', { name: 'user_a' })
  userA!: string;

  @PrimaryColumn('text', { name: 'user_b' })
  userB!: string;

  @Column('text', { name: 'created_at' })
  createdAt!: string;
}
