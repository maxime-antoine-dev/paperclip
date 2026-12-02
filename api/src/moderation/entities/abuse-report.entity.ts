import { Column, Entity, PrimaryColumn } from 'typeorm';
import type { ReportReason } from '@paperclip/core/moderation';

/** A reader's report of a published page (lot 7), until the operator removes the page or dismisses it. */
@Entity({ name: 'abuse_report' })
export class AbuseReportEntity {
  @PrimaryColumn('text')
  id!: string;

  /** Cascades: a purged project takes its page and its reports with it. */
  @Column('text', { name: 'publication_id' })
  publicationId!: string;

  @Column('text')
  reason!: ReportReason;

  @Column('text', { default: '' })
  details!: string;

  /** Where the operator can answer, if the reader gave it. */
  @Column('text', { nullable: true })
  email!: string | null;

  /** The account that reported it, when signed in. */
  @Column('text', { name: 'reporter_id', nullable: true })
  reporterId!: string | null;

  @Column('text', { name: 'created_at' })
  createdAt!: string;

  @Column('text', { name: 'resolved_at', nullable: true })
  resolvedAt!: string | null;

  /** "removed" (the page was) or "dismissed". */
  @Column('text', { nullable: true })
  resolution!: 'removed' | 'dismissed' | null;

  @Column('text', { name: 'resolved_by', nullable: true })
  resolvedBy!: string | null;
}
