import { Global, Module } from '@nestjs/common';
import { QuotaService } from './quota.service';
import { WriteBudget } from './write-budget.service';

/**
 * The storage quota (lot 7) and the hourly write budget (lot 12). Global: every module that
 * stores something checks them.
 */
@Global()
@Module({
  providers: [QuotaService, WriteBudget],
  exports: [QuotaService, WriteBudget],
})
export class QuotaModule {}
