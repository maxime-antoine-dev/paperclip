import fsp from 'node:fs/promises';
import path from 'node:path';
import { Inject } from '@nestjs/common';
import { CommandBus, CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import type { Board } from '@paperclip/core/model';
import { ApiError } from '../../../common/api-error';
import { PublicFetch } from '../../../common/fetch/public-fetch';
import type { UploadedFileData } from '../../../common/uploads/file-upload.interceptor';
import { CONFIG, type Config } from '../../../config/config';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { QuotaService } from '../../../quota/quota.service';
import { UploadImageCommand } from '../../../uploads/commands/upload-image/upload-image.command';
import type { UploadedImage } from '../../../uploads/commands/upload-image/upload-image.handler';
import { UploadEntity } from '../../../uploads/entities/upload.entity';
import { sniffImage } from '../../../uploads/image-types';
import { ChangeBoardCommand } from '../change-board/change-board.command';
import type { ChangeBoardResult } from '../change-board/change-board.handler';
import { AddImageCommand } from './add-image.command';

/**
 * Fetches the picture (its type read from its bytes), stores it as an upload of the project
 * (the owner's quota, as in the app), then sets it on the capsule through the same checked
 * change as change_board. The cheap checks come first: no fetch for a capsule that is not
 * there, a board the person cannot edit, or an owner whose storage is full. A picture the
 * capsule could not take after all (deleted meanwhile) is removed, so it counts for nothing.
 */
@CommandHandler(AddImageCommand)
export class AddImageHandler implements ICommandHandler<AddImageCommand, ChangeBoardResult> {
  constructor(
    @Inject(CONFIG) private readonly config: Config,
    private readonly dataSource: DataSource,
    private readonly access: ProjectAccessService,
    private readonly quota: QuotaService,
    private readonly fetcher: PublicFetch,
    private readonly commands: CommandBus,
  ) {}

  async execute({ user, app, projectId, capsuleId, file }: AddImageCommand): Promise<ChangeBoardResult> {
    const { project } = await this.access.check(projectId, { user, shareToken: null }, 'editor');
    const board = JSON.parse(project.state) as Board;
    if (!board.capsules.some((c) => c.id === capsuleId)) {
      throw new ApiError('NOT_FOUND', 'That capsule is not on this board: read_board gives the ids.');
    }
    await this.quota.assertRoom(project.ownerId, project.ownerId === user.id ? 'yours' : 'project');
    const got = await this.fetcher.get(file.link, this.config.maxUploadBytes, user.id);
    const mime = sniffImage(got.data);
    if (!mime) throw new ApiError('UNSUPPORTED_FILE', 'That file is not a PNG, JPEG, GIF, WebP or AVIF picture.');
    const upload = {
      buffer: got.data, size: got.data.length, mimetype: mime, originalname: file.name || got.name,
    } as UploadedFileData;
    const stored = await this.commands.execute<UploadImageCommand, UploadedImage>(new UploadImageCommand(project.id, { user, shareToken: null }, upload));
    const r = await this.commands.execute<ChangeBoardCommand, ChangeBoardResult>(
      new ChangeBoardCommand(user, app, project.id, [{ op: 'updateCapsule', id: capsuleId, patch: { image: stored.ref } }]),
    );
    if (!r.applied.length) {
      await this.dataSource.transaction((m) => m.delete(UploadEntity, { id: stored.id }));
      await fsp.rm(path.join(this.config.dataDir, 'uploads', project.id, stored.id), { force: true });
      this.quota.forget(project.ownerId);
    }
    return r;
  }
}
