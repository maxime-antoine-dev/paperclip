import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { QuotaService, type StorageUse } from '../../../quota/quota.service';
import { GetStorageQuery } from './get-storage.query';

export type Storage = { use: StorageUse; quota: number | null };

@QueryHandler(GetStorageQuery)
export class GetStorageHandler implements IQueryHandler<GetStorageQuery, Storage> {
  constructor(private readonly quota: QuotaService) {}

  async execute({ userId }: GetStorageQuery): Promise<Storage> {
    return { use: await this.quota.usage(userId), quota: this.quota.quota };
  }
}
