import { Global, Module } from '@nestjs/common';
import { QuotaService } from './quota.service';

/** The storage quota (lot 7). Global: every module that stores something checks it. */
@Global()
@Module({
  providers: [QuotaService],
  exports: [QuotaService],
})
export class QuotaModule {}
