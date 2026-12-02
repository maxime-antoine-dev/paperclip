import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { ApiError } from '../../../common/api-error';
import { OK, type OkDto } from '../../../common/dto/ok.dto';
import { nowIso } from '../../../common/ids';
import { CONFIG, type Config } from '../../../config/config';
import { TermsAcceptanceEntity } from '../../entities/terms-acceptance.entity';
import { AcceptTermsCommand } from './accept-terms.command';

/**
 * Records the acceptance, once per version: accepting again keeps the first time. A version
 * other than the current one is refused, so nobody accepts terms they were not shown.
 */
@CommandHandler(AcceptTermsCommand)
export class AcceptTermsHandler implements ICommandHandler<AcceptTermsCommand, OkDto> {
  constructor(
    @Inject(CONFIG) private readonly config: Config,
    private readonly dataSource: DataSource,
  ) {}

  async execute({ userId, version }: AcceptTermsCommand): Promise<OkDto> {
    const terms = this.config.terms;
    if (!terms) return OK;
    if (version !== terms.version) throw new ApiError('INVALID_REQUEST', 'The terms changed since this page was opened. Reload it.');
    await this.dataSource.transaction((m) => m.createQueryBuilder().insert().into(TermsAcceptanceEntity)
      .values({ userId, version: terms.version, acceptedAt: nowIso() }).orIgnore().execute());
    return OK;
  }
}
