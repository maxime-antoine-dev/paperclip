import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import type { Snapshot } from '@paperclip/core/publishing';
import type { FileDownload } from '../../../common/file-download';
import { CONFIG, type Config } from '../../../config/config';
import { ProjectEntity } from '../../../projects/entities/project.entity';
import { PublicationEntity } from '../../entities/publication.entity';
import { pageCsp, renderNotThere, renderPage, renderSignIn } from '../../page-html';
import { PublishingService, REF } from '../../publishing.service';
import { GetPublishedPageQuery } from './get-published-page.query';

/**
 * The page of a published piece, for anyone: 200 with the page, 410 once it was unpublished,
 * its project deleted or the operator removed it after a report (lot 7), 404 for an address that never had one (or with publishing off).
 * A piece for friends (lot 5) answers 401 with a sign-in link to someone signed out, and
 * 404 to anyone who is not the author or one of their friends. Always HTML, since people
 * open it in a browser. Checked again on every visit.
 */
@QueryHandler(GetPublishedPageQuery)
export class GetPublishedPageHandler implements IQueryHandler<GetPublishedPageQuery, FileDownload> {
  constructor(
    @Inject(CONFIG) private readonly config: Config,
    private readonly dataSource: DataSource,
    private readonly publishing: PublishingService,
  ) {}

  async execute({ ref, user }: GetPublishedPageQuery): Promise<FileDownload> {
    const ctx = { appUrl: this.config.appUrl, assets: this.config.readerAssets };
    const headers = (robots: boolean, personal = false): Record<string, string> => ({
      'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': pageCsp(ctx.assets),
      // A page for friends is for this person only: no shared cache keeps it.
      'Cache-Control': personal ? 'private, no-cache' : 'no-cache',
      ...(robots ? {} : { 'X-Robots-Tag': 'noindex' }),
    });
    const answer = (why: 'none' | 'unpublished' | 'removed'): FileDownload => ({ status: why === 'none' ? 404 : 410, headers: headers(false), body: Buffer.from(renderNotThere(why, ctx)) });

    const id = REF.exec(ref)?.[1];
    const row = id ? await this.dataSource.manager.findOneBy(PublicationEntity, { id }) : null;
    if (!row) return answer('none');
    const may = await this.publishing.readable(row, user);
    // Someone who could not read it is not told that a page was there and was removed (lot 7).
    if (may === 'no') return answer('none');
    if (row.removedAt) return answer('removed');
    const project = await this.dataSource.manager.findOneBy(ProjectEntity, { id: row.projectId });
    const gone = !row.snapshot || !project || project.deletedAt;
    // A piece that is gone says so, rather than asking to sign in for nothing.
    if (may === 'sign-in') {
      if (gone || !row.snapshot) return answer('unpublished');
      const lang = (JSON.parse(row.snapshot) as Snapshot).lang;
      return { status: 401, headers: headers(false, true), body: Buffer.from(renderSignIn(`/a/${ref}`, ctx, lang)) };
    }
    if (gone || !row.snapshot) return answer('unpublished');
    const friends = row.audience === 'friends';
    const author = friends ? await this.publishing.authorName(row.ownerId) : null;
    const html = renderPage(JSON.parse(row.snapshot) as Snapshot, {
      ...ctx, id: row.id, slug: row.slug, version: row.version, audience: row.audience, publishedAt: row.publishedAt, updatedAt: row.updatedAt, author,
    });
    return { status: 200, headers: headers(row.audience === 'public', friends), body: Buffer.from(html) };
  }
}
