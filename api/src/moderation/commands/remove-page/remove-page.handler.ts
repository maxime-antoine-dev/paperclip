import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { ApiError } from '../../../common/api-error';
import { OK, type OkDto } from '../../../common/dto/ok.dto';
import { nowIso } from '../../../common/ids';
import { PublicationEntity } from '../../../publishing/entities/publication.entity';
import { ModerationService } from '../../moderation.service';
import { RemovePageCommand } from './remove-page.command';

/**
 * The page answers 410 from now on, and its owner cannot publish it again until the
 * operator restores it. Its snapshot and files stay, so restoring brings back the same page.
 * Removing a page that is already removed changes nothing.
 */
@CommandHandler(RemovePageCommand)
export class RemovePageHandler implements ICommandHandler<RemovePageCommand, OkDto> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly moderation: ModerationService,
  ) {}

  async execute({ publicationId, adminId }: RemovePageCommand): Promise<OkDto> {
    await this.dataSource.transaction(async (m) => {
      if (!(await m.existsBy(PublicationEntity, { id: publicationId }))) throw new ApiError('NOT_FOUND', 'No page has this id.');
      await this.moderation.removePages(m, [publicationId], nowIso(), adminId);
    });
    return OK;
  }
}
