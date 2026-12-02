import { Inject, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { CONFIG, type Config } from '../config/config';
import { TermsAcceptanceEntity } from './entities/terms-acceptance.entity';

/**
 * Who accepted the server's current terms (lot 7). The answer is kept in memory once it is
 * yes: the version only changes with the server's settings, at a restart, and an acceptance
 * is never taken back. A no is read again every time, so accepting takes effect at once.
 */
@Injectable()
export class TermsService {
  private readonly accepted = new Set<string>();

  constructor(
    @Inject(CONFIG) private readonly config: Config,
    private readonly dataSource: DataSource,
  ) {}

  /** True when the server asks for no terms, or the account accepted the current version. */
  async hasAccepted(userId: string): Promise<boolean> {
    const terms = this.config.terms;
    if (!terms || this.accepted.has(userId)) return true;
    const yes = await this.dataSource.manager.existsBy(TermsAcceptanceEntity, { userId, version: terms.version });
    if (yes) this.accepted.add(userId);
    return yes;
  }
}
