import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { isReportReason, REPORT_LIMITS, REPORT_REASONS } from '@paperclip/core/moderation';
import { ApiError } from '../../../common/api-error';
import { OK, type OkDto } from '../../../common/dto/ok.dto';
import { nowIso, serverId } from '../../../common/ids';
import { CONFIG, type Config } from '../../../config/config';
import { pageUrl } from '../../../publishing/page-html';
import { PublicationEntity } from '../../../publishing/entities/publication.entity';
import { PublishingService } from '../../../publishing/publishing.service';
import { AbuseReportEntity } from '../../entities/abuse-report.entity';
import { ModerationService, pageIdOf } from '../../moderation.service';
import { ReportPageCommand } from './report-page.command';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Records the report and tells the operator. Only a page that is up, and that the person
 * reporting may read, can be reported: anyone else gets the same 404 as for no page, so a
 * report cannot tell whether a friends' page exists. Five reports an hour from one
 * address; the row is written first, the email after, outside.
 */
@CommandHandler(ReportPageCommand)
export class ReportPageHandler implements ICommandHandler<ReportPageCommand, OkDto> {
  constructor(
    @Inject(CONFIG) private readonly config: Config,
    private readonly dataSource: DataSource,
    private readonly moderation: ModerationService,
    private readonly publishing: PublishingService,
  ) {}

  async execute({ ip, user, body }: ReportPageCommand): Promise<OkDto> {
    const id = pageIdOf(body.page);
    if (!id) throw new ApiError('INVALID_REQUEST', 'Say which page: its address.');
    if (!isReportReason(body.reason)) throw new ApiError('INVALID_REQUEST', 'Choose what is wrong with the page.');
    const details = typeof body.details === 'string' ? body.details.trim() : '';
    if (details.length > REPORT_LIMITS.details) throw new ApiError('INVALID_REQUEST', `Keep the details under ${REPORT_LIMITS.details.toLocaleString('en')} characters.`);
    if (body.reason === 'other' && !details) throw new ApiError('INVALID_REQUEST', 'Say what is wrong in the details.');
    const email = typeof body.email === 'string' && body.email.trim() ? body.email.trim().toLowerCase() : (user?.email ?? null);
    if (email && (email.length > REPORT_LIMITS.email || !EMAIL.test(email))) throw new ApiError('INVALID_REQUEST', 'This email address does not look right.');
    if (!this.moderation.reports.allow(ip)) throw new ApiError('RATE_LIMITED', 'Too many reports from your connection. Try again in an hour.');

    const page = await this.dataSource.manager.findOneBy(PublicationEntity, { id });
    if (!page || !page.snapshot || page.removedAt || (await this.publishing.readable(page, user)) !== 'yes') throw new ApiError('NOT_FOUND', 'No page is published at this address.');
    await this.dataSource.transaction((m) => m.insert(AbuseReportEntity, {
      id: serverId('r'), publicationId: id, reason: body.reason as AbuseReportEntity['reason'], details, email, reporterId: user?.id ?? null, createdAt: nowIso(),
      resolvedAt: null, resolution: null, resolvedBy: null,
    }));
    const reason = REPORT_REASONS.find((r) => r.id === body.reason)!.label.toLowerCase();
    await this.moderation.alert({ title: page.title, url: pageUrl(this.config.appUrl, page.id, page.slug), reason, details });
    return OK;
  }
}
