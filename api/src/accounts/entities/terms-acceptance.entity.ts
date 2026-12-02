import { Column, Entity, PrimaryColumn } from 'typeorm';

/** Someone accepted a version of the server's terms and privacy policy (lot 7). */
@Entity({ name: 'terms_acceptance' })
export class TermsAcceptanceEntity {
  @PrimaryColumn('text', { name: 'user_id' })
  userId!: string;

  @PrimaryColumn('text')
  version!: string;

  @Column('text', { name: 'accepted_at' })
  acceptedAt!: string;
}
