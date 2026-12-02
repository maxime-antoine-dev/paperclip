import { Inject } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { ApiError } from '../../../common/api-error';
import { nowIso } from '../../../common/ids';
import { CONFIG, type Config } from '../../../config/config';
import { AccountSuspensionEntity } from '../../entities/account-suspension.entity';
import { ModerationService } from '../../moderation.service';
import { SuspendAccountCommand } from './suspend-account.command';

export type Suspended = { pagesRemoved: number };

/**
 * One transaction: the suspension, the end of every session (Better Auth's table), and the
 * removal of the pages of the projects it owns. Sign-in is refused afterwards by Better
 * Auth's session hook, and AI apps by the MCP route (see auth.ts and get-app-user).
 * Suspending an account twice keeps the first reason.
 */
@CommandHandler(SuspendAccountCommand)
export class SuspendAccountHandler implements ICommandHandler<SuspendAccountCommand, Suspended> {
  constructor(
    @Inject(CONFIG) private readonly config: Config,
    private readonly dataSource: DataSource,
    private readonly moderation: ModerationService,
  ) {}

  async execute({ userId, reason, adminId }: SuspendAccountCommand): Promise<Suspended> {
    const note = typeof reason === 'string' ? reason.trim().slice(0, 500) : '';
    if (userId === adminId) throw new ApiError('INVALID_REQUEST', 'You cannot suspend your own account.');
    const at = nowIso();
    const pagesRemoved = await this.dataSource.transaction(async (m) => {
      const [user] = await m.query<{ email: string }[]>('select email from "user" where id = ?', [userId]);
      if (!user) throw new ApiError('NOT_FOUND', 'No account has this id.');
      if (this.config.adminEmails.includes(user.email.toLowerCase())) {
        throw new ApiError('INVALID_REQUEST', 'This account is an admin of the server: take it out of ADMIN_EMAILS first.');
      }
      await m.createQueryBuilder().insert().into(AccountSuspensionEntity)
        .values({ userId, reason: note, createdAt: at, createdBy: adminId }).orIgnore().execute();
      await m.query('delete from session where userId = ?', [userId]);
      const pages = await m.query<{ id: string }[]>(
        `select pb.id from publication pb join project p on p.id = pb.project_id
         where p.owner_id = ? and pb.snapshot is not null and pb.removed_at is null`, [userId]);
      return this.moderation.removePages(m, pages.map((p) => p.id), at, adminId);
    });
    return { pagesRemoved };
  }
}
