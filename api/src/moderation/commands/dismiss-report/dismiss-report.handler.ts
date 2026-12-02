import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { ApiError } from '../../../common/api-error';
import { OK, type OkDto } from '../../../common/dto/ok.dto';
import { nowIso } from '../../../common/ids';
import { AbuseReportEntity } from '../../entities/abuse-report.entity';
import { DismissReportCommand } from './dismiss-report.command';

@CommandHandler(DismissReportCommand)
export class DismissReportHandler implements ICommandHandler<DismissReportCommand, OkDto> {
  constructor(private readonly dataSource: DataSource) {}

  async execute({ reportId, adminId }: DismissReportCommand): Promise<OkDto> {
    const r = await this.dataSource.transaction((m) => m.createQueryBuilder().update(AbuseReportEntity)
      .set({ resolvedAt: nowIso(), resolution: 'dismissed', resolvedBy: adminId })
      .where('id = :id and resolved_at is null', { id: reportId }).execute());
    if (!r.affected) throw new ApiError('NOT_FOUND', 'No open report has this id.');
    return OK;
  }
}
