import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { ApiError } from '../../../common/api-error';
import { OK, type OkDto } from '../../../common/dto/ok.dto';
import { AccountSuspensionEntity } from '../../entities/account-suspension.entity';
import { LiftSuspensionCommand } from './lift-suspension.command';

@CommandHandler(LiftSuspensionCommand)
export class LiftSuspensionHandler implements ICommandHandler<LiftSuspensionCommand, OkDto> {
  constructor(private readonly dataSource: DataSource) {}

  async execute({ userId }: LiftSuspensionCommand): Promise<OkDto> {
    const r = await this.dataSource.transaction((m) => m.delete(AccountSuspensionEntity, { userId }));
    if (!r.affected) throw new ApiError('NOT_FOUND', 'This account is not suspended.');
    return OK;
  }
}
