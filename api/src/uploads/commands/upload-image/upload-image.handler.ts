import fsp from 'node:fs/promises';
import path from 'node:path';
import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { ApiError } from '../../../common/api-error';
import { nowIso, serverId } from '../../../common/ids';
import { CONFIG, type Config } from '../../../config/config';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { QuotaService } from '../../../quota/quota.service';
import { UploadEntity } from '../../entities/upload.entity';
import { IMAGE_TYPES } from '../../image-types';
import { UploadImageCommand } from './upload-image.command';

export type UploadedImage = { id: string; ref: string; name: string };

@CommandHandler(UploadImageCommand)
export class UploadImageHandler implements ICommandHandler<UploadImageCommand, UploadedImage> {
  constructor(
    @Inject(CONFIG) private readonly config: Config,
    private readonly dataSource: DataSource,
    private readonly access: ProjectAccessService,
    private readonly quota: QuotaService,
  ) {}

  async execute({ projectId, viewer, file }: UploadImageCommand): Promise<UploadedImage> {
    const { project, user } = await this.access.check(projectId, viewer, 'editor');
    if (!file) throw new ApiError('INVALID_REQUEST', 'Send the image as the "file" field.');
    if (!IMAGE_TYPES[file.mimetype]) throw new ApiError('UNSUPPORTED_FILE', 'Only PNG, JPEG, GIF, WebP and AVIF images can be uploaded for now.');
    if (file.size > this.config.maxUploadBytes) {
      throw new ApiError('TOO_LARGE', `Images are limited to ${Math.round(this.config.maxUploadBytes / 1048576)} MB.`);
    }
    const name = (file.originalname || 'image').replace(/[^\w.\- ]+/g, '_').slice(0, 200);
    const id = serverId('f');
    // An image counts for the project's owner, whoever adds it.
    const counted = await this.quota.read(project.ownerId);
    await this.dataSource.transaction(async (m) => {
      await this.quota.check(m, counted, file.size, project.ownerId === user!.id ? 'yours' : 'project');
      await m.insert(UploadEntity, { id, projectId: project.id, userId: user!.id, name, mime: file.mimetype, size: file.size, createdAt: nowIso() });
    });
    const dir = path.join(this.config.dataDir, 'uploads', project.id);
    await fsp.mkdir(dir, { recursive: true });
    await fsp.writeFile(path.join(dir, id), file.buffer);
    return { id, ref: `file:${id}`, name };
  }
}
