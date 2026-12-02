import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import type { Snapshot } from '@paperclip/core/publishing';
import type { FileDownload } from '../../../common/file-download';
import { CONFIG, type Config } from '../../../config/config';
import { ProjectEntity } from '../../../projects/entities/project.entity';
import { PublicationEntity } from '../../entities/publication.entity';
import { pageCsp, renderNotThere, renderPage } from '../../page-html';
import { REF } from '../../publishing.service';
import { GetPublishedPageQuery } from './get-published-page.query';

/**
 * The page of a published piece, for anyone: 200 with the page, 410 once it was unpublished
 * or its project deleted, 404 for an address that never had one (or with publishing off).
 * Always HTML, since people open it in a browser. Checked again on every visit.
 */
@QueryHandler(GetPublishedPageQuery)
export class GetPublishedPageHandler implements IQueryHandler<GetPublishedPageQuery, FileDownload> {
  constructor(
    @Inject(CONFIG) private readonly config: Config,
    private readonly dataSource: DataSource,
  ) {}

  async execute({ ref }: GetPublishedPageQuery): Promise<FileDownload> {
    const ctx = { appUrl: this.config.appUrl, assets: this.config.readerAssets };
    const headers = (robots: boolean): Record<string, string> => ({
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': pageCsp(ctx.assets),
      'Cache-Control': 'no-cache',
      ...(robots ? {} : { 'X-Robots-Tag': 'noindex' }),
    });
    const answer = (status: 404 | 410) => ({ status, headers: headers(false), body: Buffer.from(renderNotThere(status === 410, ctx)) });

    const id = this.config.publishing ? REF.exec(ref)?.[1] : undefined;
    const row = id ? await this.dataSource.manager.findOneBy(PublicationEntity, { id }) : null;
    if (!row) return answer(404);
    const project = await this.dataSource.manager.findOneBy(ProjectEntity, { id: row.projectId });
    if (!row.snapshot || !project || project.deletedAt) return answer(410);
    const html = renderPage(JSON.parse(row.snapshot) as Snapshot, {
      ...ctx, id: row.id, slug: row.slug, version: row.version, audience: row.audience, publishedAt: row.publishedAt, updatedAt: row.updatedAt,
    });
    return { status: 200, headers: headers(row.audience === 'public'), body: Buffer.from(html) };
  }
}
