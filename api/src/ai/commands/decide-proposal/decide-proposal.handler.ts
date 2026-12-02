import { CommandBus, CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import type { Actor } from '@paperclip/core/model';
import { ApiError } from '../../../common/api-error';
import { nowIso } from '../../../common/ids';
import { ApplyOpsCommand } from '../../../board/commands/apply-ops/apply-ops.command';
import type { ApplyOpsResult } from '../../../board/commands/apply-ops/apply-ops.handler';
import { proposalView, type ProposalView } from '../../chat-views';
import { AiProposalEntity } from '../../entities/ai-proposal.entity';
import { DecideProposalCommand } from './decide-proposal.command';

/**
 * Accepts or rejects a proposal. Accepting applies its changes through ApplyOpsCommand,
 * credited to the AI that proposed them, with op ids derived from the proposal, so an
 * accept that is retried after a failure applies nothing twice. Changes the board no longer takes (a capsule
 * deleted since) are listed as problems; the others apply.
 */
@CommandHandler(DecideProposalCommand)
export class DecideProposalHandler implements ICommandHandler<DecideProposalCommand, { proposal: ProposalView }> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly commands: CommandBus,
  ) {}

  async execute({ user, projectId, proposalId, accept }: DecideProposalCommand): Promise<{ proposal: ProposalView }> {
    if (typeof accept !== 'boolean') throw new ApiError('INVALID_REQUEST', 'Say whether you accept: { "accept": true } or false.');
    const repo = this.dataSource.getRepository(AiProposalEntity);
    const row = await repo.findOneBy({ id: proposalId, projectId, userId: user.id });
    if (!row) throw new ApiError('NOT_FOUND', 'This proposal no longer exists.');
    if (row.status !== 'pending') throw new ApiError('PROPOSAL_CLOSED', `This proposal was already ${row.status}.`);
    // Claimed first, under a guard: of two decisions at once, only one goes on. An accept
    // applies the changes only once it holds the proposal, so a reject cannot land after them.
    const status = accept ? 'accepted' : 'rejected';
    const claimed = await this.dataSource.transaction(async (m) =>
      m.update(AiProposalEntity, { id: row.id, status: 'pending' }, { status, decidedAt: nowIso() }));
    if (!claimed.affected) throw new ApiError('PROPOSAL_CLOSED', 'This proposal was already decided.');
    if (accept) {
      const ops = (JSON.parse(row.ops) as unknown[]).map((op, i) => ({ id: `${row.id}:${i}`, op }));
      let problems: string[];
      try {
        const r = await this.commands.execute<ApplyOpsCommand, ApplyOpsResult>(
          new ApplyOpsCommand(projectId, { user, shareToken: null }, ops, null, JSON.parse(row.actor) as Actor),
        );
        problems = r.results.flatMap((x, i) => (x.ok ? [] : [`Change ${i + 1}: ${x.error}`]));
      } catch (e) {
        // Nothing was applied (no access any more, the project is gone): it can be decided again.
        await this.dataSource.transaction(async (m) =>
          m.update(AiProposalEntity, { id: row.id, status: 'accepted' }, { status: 'pending', decidedAt: null }));
        throw e;
      }
      if (problems.length) {
        await this.dataSource.transaction(async (m) => m.update(AiProposalEntity, { id: row.id }, { problems: JSON.stringify(problems) }));
      }
    }
    const decided = await repo.findOneByOrFail({ id: row.id });
    return { proposal: proposalView(decided) };
  }
}
