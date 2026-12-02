import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { ApiError } from '../../../common/api-error';
import { OK, type OkDto } from '../../../common/dto/ok.dto';
import { PublicationEntity } from '../../../publishing/entities/publication.entity';
import { RestorePageCommand } from './restore-page.command';

@CommandHandler(RestorePageCommand)
export class RestorePageHandler implements ICommandHandler<RestorePageCommand, OkDto> {
  constructor(private readonly dataSource: DataSource) {}

  async execute({ publicationId }: RestorePageCommand): Promise<OkDto> {
    const r = await this.dataSource.transaction((m) => m.createQueryBuilder().update(PublicationEntity).set({ removedAt: null })
      .where('id = :id and removed_at is not null', { id: publicationId }).execute());
    if (!r.affected) throw new ApiError('NOT_FOUND', 'No removed page has this id.');
    return OK;
  }
}
