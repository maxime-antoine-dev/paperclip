import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { AppRunEntity } from '../../entities/app-run.entity';
import { ForgetAppRunsCommand } from './forget-app-runs.command';

@CommandHandler(ForgetAppRunsCommand)
export class ForgetAppRunsHandler implements ICommandHandler<ForgetAppRunsCommand, number> {
  constructor(private readonly dataSource: DataSource) {}

  async execute({ days, now }: ForgetAppRunsCommand): Promise<number> {
    const before = new Date(now.getTime() - days * 86_400_000).toISOString();
    const r = await this.dataSource.transaction((m) => m.createQueryBuilder().delete().from(AppRunEntity).where('created_at < :before', { before }).execute());
    return r.affected ?? 0;
  }
}
