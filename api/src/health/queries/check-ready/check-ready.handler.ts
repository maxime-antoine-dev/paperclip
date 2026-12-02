import fsp from 'node:fs/promises';
import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { ApiError } from '../../../common/api-error';
import { CONFIG, type Config } from '../../../config/config';
import { CheckReadyQuery } from './check-ready.query';

export type Ready = { ok: true; diskFree: number | null };

/** Below this, the disk is as good as full: uploads and backups would start failing. */
const MIN_FREE = 256 * 1024 * 1024;

/**
 * For an uptime check: 200 while the database answers a query and the disk that holds
 * DATA_DIR keeps 256 MB and 2% free; 503 `NOT_READY` otherwise, saying which.
 */
@QueryHandler(CheckReadyQuery)
export class CheckReadyHandler implements IQueryHandler<CheckReadyQuery, Ready> {
  constructor(
    @Inject(CONFIG) private readonly config: Config,
    private readonly dataSource: DataSource,
  ) {}

  async execute(): Promise<Ready> {
    try {
      await this.dataSource.query('select 1');
    } catch {
      throw new ApiError('NOT_READY', 'The database does not answer.');
    }
    const disk = await fsp.statfs(this.config.dataDir).catch(() => null);
    if (!disk) return { ok: true, diskFree: null };
    const free = disk.bavail * disk.bsize;
    if (free < MIN_FREE || free < disk.blocks * disk.bsize * 0.02) throw new ApiError('NOT_READY', `The disk is almost full (${Math.round(free / 1048576)} MB free).`);
    return { ok: true, diskFree: free };
  }
}
