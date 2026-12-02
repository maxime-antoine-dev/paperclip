import { Inject, Injectable, Logger } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { RateLimiter } from '../common/http/rate-limiter';
import { CONFIG, type Config } from '../config/config';
import { actionMail } from '../mail/action-mail';
import { MailService } from '../mail/mail.service';
import { PublicationEntity } from '../publishing/entities/publication.entity';
import { AbuseReportEntity } from './entities/abuse-report.entity';

/** A published page's id from what a reader gives: the id, or the page's address. */
export function pageIdOf(page: unknown): string | null {
  if (typeof page !== 'string') return null;
  const m = /(?:^|\/a\/)([a-z0-9]{12})(?:-[a-z0-9-]{0,80})?\/?$/.exec(page.trim().split(/[?#]/)[0]);
  return m ? m[1] : null;
}

/**
 * What reports, removals and suspensions share (lot 7): taking pages down, the limits on
 * reports, and telling the operator.
 */
@Injectable()
export class ModerationService {
  /** Reports from one address: 5 an hour. */
  readonly reports = new RateLimiter(5, 3600_000);
  /** Emails to the operator about reports: 20 an hour in all, so a flood of reports is not a flood of mail. */
  private readonly alerts = new RateLimiter(20, 3600_000);
  private readonly logger = new Logger('Moderation');

  constructor(
    @Inject(CONFIG) private readonly config: Config,
    private readonly dataSource: DataSource,
    private readonly mail: MailService,
  ) {}

  /**
   * Removes these pages (they answer 410) and closes their open reports as removed. Pages
   * already removed or unpublished are left as they are. Inside the caller's transaction.
   */
  async removePages(m: EntityManager, publicationIds: string[], at: string, by: string | null): Promise<number> {
    let removed = 0;
    for (const id of publicationIds) {
      const r = await m.createQueryBuilder().update(PublicationEntity).set({ removedAt: at })
        .where('id = :id and removed_at is null', { id }).execute();
      removed += r.affected ?? 0;
      await m.createQueryBuilder().update(AbuseReportEntity).set({ resolvedAt: at, resolution: 'removed', resolvedBy: by })
        .where('publication_id = :id and resolved_at is null', { id }).execute();
    }
    return removed;
  }

  /** The operator hears about a new report, by email, unless too many came this hour. */
  async alert(report: { title: string; url: string; reason: string; details: string }): Promise<void> {
    if (!this.config.adminEmails.length) {
      this.logger.warn(`A page was reported (${report.url}), and ADMIN_EMAILS names nobody to tell.`);
      return;
    }
    if (!this.alerts.allow('all')) return;
    const lines = [
      `A reader reported “${report.title}” (${report.url}) as: ${report.reason}.`,
      ...(report.details ? [`They wrote: ${report.details}`] : []),
      'Open the admin page to remove it or dismiss the report.',
    ];
    for (const to of this.config.adminEmails) {
      await this.mail.send(actionMail(to, 'A page was reported on paperclip', lines, { label: 'Open the reports', url: `${this.config.appUrl}/admin` }))
        .catch((e: unknown) => this.logger.error(`Could not email ${to} about a report: ${e instanceof Error ? e.message : String(e)}`));
    }
  }

  /** The accounts that are suspended, among these. */
  async suspended(userIds: string[]): Promise<Set<string>> {
    if (!userIds.length) return new Set();
    const rows = await this.dataSource.query<{ user_id: string }[]>(
      `select user_id from account_suspension where user_id in (${userIds.map(() => '?').join(',')})`, userIds);
    return new Set(rows.map((r) => r.user_id));
  }
}
