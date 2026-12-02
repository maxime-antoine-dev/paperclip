import fsp from 'node:fs/promises';
import path from 'node:path';
import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { sourceCaption, sourceLabel } from '@paperclip/core/charts';
import { escapeMarkdown } from '@paperclip/core/markdown';
import {
  cleanPublishedTable, isAudience, publishedChart, PUBLISH_LIMITS, PublishError, slugOf, snapshotOf, type PublishedFigure,
} from '@paperclip/core/publishing';
import { ApiError } from '../../../common/api-error';
import { nowIso } from '../../../common/ids';
import { CONFIG, type Config } from '../../../config/config';
import { ProjectEntity } from '../../../projects/entities/project.entity';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { QuotaService } from '../../../quota/quota.service';
import { UploadEntity } from '../../../uploads/entities/upload.entity';
import { IMAGE_TYPES } from '../../../uploads/image-types';
import type { PublicationStatus } from '../../dto/publication.dto';
import { PublicationEntity } from '../../entities/publication.entity';
import { PublicationFilesService } from '../../publication-files.service';
import { publicId, PublishingService } from '../../publishing.service';
import { PublishCommand } from './publish.command';

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;

const removed = () => new ApiError('PAGE_REMOVED', 'The operator of this server removed this page after a report. Write to them to have it restored.');

type SentChart = { table: unknown; still: Buffer | null };

/** The charts the browser drew, by capsule, with their still pictures checked. */
function sentCharts(raw: unknown): Map<string, SentChart> {
  if (raw === undefined) return new Map();
  if (!Array.isArray(raw)) throw new ApiError('INVALID_REQUEST', 'The charts must be a list.');
  if (raw.length > PUBLISH_LIMITS.charts) throw new ApiError('INVALID_REQUEST', `A piece can publish ${PUBLISH_LIMITS.charts} charts at most.`);
  const out = new Map<string, SentChart>();
  for (const item of raw) {
    const { capsuleId, table, still } = (item ?? {}) as { capsuleId?: unknown; table?: unknown; still?: unknown };
    if (typeof capsuleId !== 'string' || !capsuleId) throw new ApiError('INVALID_REQUEST', 'A chart came without its capsule.');
    let png: Buffer | null = null;
    if (still != null) {
      if (typeof still !== 'string' || still.length > Math.ceil(PUBLISH_LIMITS.stillBytes / 3) * 4 || !BASE64.test(still)) {
        throw new ApiError('INVALID_REQUEST', 'A chart\'s picture is not a PNG, or is too large.');
      }
      png = Buffer.from(still, 'base64');
      if (!png.subarray(0, 8).equals(PNG)) throw new ApiError('INVALID_REQUEST', 'A chart\'s picture is not a PNG.');
    }
    out.set(capsuleId, { table, still: png });
  }
  return out;
}

/**
 * Publishing (lot 9), by the owner: the server assembles the piece from the board itself;
 * the browser sends only what it alone can make, each chart's table after its steps and a
 * still picture. Files are written before the row, outside the transaction; the row is
 * saved with a guarded WHERE, and the older version's files go once it is.
 */
@CommandHandler(PublishCommand)
export class PublishHandler implements ICommandHandler<PublishCommand, PublicationStatus> {
  constructor(
    @Inject(CONFIG) private readonly config: Config,
    private readonly dataSource: DataSource,
    private readonly access: ProjectAccessService,
    private readonly publishing: PublishingService,
    private readonly files: PublicationFilesService,
    private readonly quota: QuotaService,
  ) {}

  async execute({ projectId, user, body }: PublishCommand): Promise<PublicationStatus> {
    // A piece for friends (lot 5) reaches no stranger: it needs no PUBLISHING=on.
    if (!this.config.publishing && body.audience !== 'friends') throw new ApiError('PUBLISHING_OFF', 'Publishing is off on this server: share it with your friends instead.');
    const { project } = await this.access.check(projectId, { user, shareToken: null }, 'owner');
    if (!isAudience(body.audience)) throw new ApiError('INVALID_REQUEST', 'The audience is "link", "public" or "friends".');
    const audience = body.audience;
    if (!Number.isInteger(body.boardVersion)) throw new ApiError('INVALID_REQUEST', 'Say which version of the board the charts were drawn from (boardVersion).');
    const charts = sentCharts(body.charts);
    const done = await this.publishing.exclusive(project.id, async () => {
      // The browser drew the charts from its board: the text must come from the same one.
      const current = await this.dataSource.manager.findOneBy(ProjectEntity, { id: project.id });
      if (!current || current.deletedAt) throw new ApiError('PROJECT_NOT_FOUND', 'This project does not exist, or you do not have access to it.');
      if (current.version !== body.boardVersion) {
        throw new ApiError('PUBLISHING_BUSY', 'The board changed while the piece was being prepared. Publish again.');
      }
      const { piece, cites } = await this.publishing.pieceOf(current);
      if (!piece.sections.some((s) => s.blocks.length)) {
        throw new ApiError('INVALID_REQUEST', 'There is nothing to publish yet: write in a section, or add a picture or a chart to one.');
      }
      const existing = await this.publishing.publicationOf(project.id);
      if (existing?.removedAt) throw removed();
      const id = existing?.id ?? publicId();
      const version = (existing?.version ?? 0) + 1;

      // Each figure as published, and the files to write.
      const files = new Map<string, Buffer>();
      const figures = new Map<string, PublishedFigure>();
      for (const b of piece.sections.flatMap((s) => s.blocks)) {
        if (!b.figure) continue;
        const c = b.capsule;
        if (b.figure.kind === 'chart' && c.chart) {
          const alt = c.chart.title || c.title;
          const sent = charts.get(c.id);
          if (!sent) { figures.set(c.id, { kind: 'missing', alt, reason: 'it could not be drawn when the piece was published' }); continue; }
          let table;
          try {
            table = cleanPublishedTable(sent.table, c.chart);
          } catch (e) {
            if (e instanceof PublishError) throw new ApiError('INVALID_REQUEST', `“${alt}”: ${e.message}`);
            throw e;
          }
          const still = sent.still ? `chart-${files.size + 1}.png` : null;
          if (still) files.set(still, sent.still!);
          const source = c.sourceId ? cites.get(c.sourceId) : undefined;
          figures.set(c.id, { kind: 'chart', chart: publishedChart(c.chart), table, caption: escapeMarkdown(sourceCaption(c.chart, sourceLabel(source))), still });
        } else if (c.image.startsWith('file:')) {
          const up = await this.dataSource.manager.findOneBy(UploadEntity, { id: c.image.slice(5), projectId: project.id });
          const ext = up ? IMAGE_TYPES[up.mime] : undefined;
          const bytes = up && ext ? await fsp.readFile(path.join(this.config.dataDir, 'uploads', project.id, up.id)).catch(() => null) : null;
          if (!bytes || !ext) { figures.set(c.id, { kind: 'missing', alt: c.title, reason: 'the picture is missing on the server' }); continue; }
          const file = `img-${files.size + 1}.${ext}`;
          files.set(file, bytes);
          figures.set(c.id, { kind: 'image', file, alt: c.title, caption: b.figure.caption });
        } else {
          figures.set(c.id, { kind: 'link', href: c.image, alt: c.title, caption: b.figure.caption });
        }
      }
      const snapshot = JSON.stringify(snapshotOf(piece, current.title, (b) => figures.get(b.capsule.id) ?? null));
      // The new version replaces the old one in the owner's storage.
      const filesSize = [...files.values()].reduce((n, b) => n + b.length, 0);
      const before = existing ? Buffer.byteLength(existing.snapshot ?? '') + existing.filesSize : 0;
      const adding = Buffer.byteLength(snapshot) + filesSize - before;
      // Refused before the files are written when it is plain it will not fit; checked
      // again inside the transaction, which a publish at the same moment cannot slip past.
      const counted = await this.quota.read(user.id);
      await this.quota.check(this.dataSource.manager, counted, adding, 'yours');

      await this.files.write(id, version, files);
      const at = nowIso();
      const fields = {
        ownerId: user.id, title: current.title, audience, snapshot, filesSize, boardVersion: current.version, version, updatedAt: at, unpublishedAt: null,
        // Publishing again after taking it down starts it over.
        ...(existing?.snapshot === null ? { publishedAt: at } : {}),
      };
      let saved: PublicationEntity;
      try {
        saved = await this.dataSource.transaction(async (m) => {
          // Transactions run one at a time: a project deleted since is seen here, and one
          // deleted after this commits is unpublished by its event.
          const still = await m.findOneBy(ProjectEntity, { id: project.id });
          if (!still || still.deletedAt) throw new ApiError('PROJECT_NOT_FOUND', 'This project does not exist, or you do not have access to it.');
          // A transfer committed while the charts were sent: the piece is no longer yours to publish.
          if (still.ownerId !== user.id) throw new ApiError('OWNER_ONLY', 'Only the owner can do this.');
          // The files written above are removed below if this refuses.
          await this.quota.check(m, counted, adding, 'yours');
          if (existing) {
            // Removed by the operator while this was prepared.
            if ((await m.findOneBy(PublicationEntity, { id }))?.removedAt) throw removed();
            const r = await m.createQueryBuilder().update(PublicationEntity).set(fields)
              .where('id = :id and version = :was', { id, was: existing.version }).execute();
            if (!r.affected) throw new ApiError('PUBLISHING_BUSY', 'The piece was published from somewhere else at the same time. Try again.');
            return { ...existing, ...fields };
          }
          const row: PublicationEntity = { id, projectId: project.id, slug: slugOf(current.title), publishedAt: at, removedAt: null, ...fields };
          await m.insert(PublicationEntity, row);
          return row;
        });
      } catch (e) {
        await this.files.removeVersion(id, version);
        if (e instanceof Error && /UNIQUE constraint failed: publication\.project_id/.test(e.message)) {
          throw new ApiError('PUBLISHING_BUSY', 'The piece was published from somewhere else at the same time. Try again.');
        }
        throw e;
      }
      await this.files.keepLatest(id, version);
      return this.publishing.status(saved, current, { canPublish: true, privateSources: await this.publishing.privateSources(piece) });
    });
    if (!done) throw new ApiError('PUBLISHING_BUSY', 'The piece is being published already. Wait a moment.');
    return done;
  }
}
