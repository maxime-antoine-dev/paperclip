import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { messageView, proposalView, type ChatMessageView, type ProposalView } from '../../chat-views';
import { AiMessageEntity } from '../../entities/ai-message.entity';
import { AiProposalEntity } from '../../entities/ai-proposal.entity';
import { GetChatQuery } from './get-chat.query';

/** How many messages the panel loads: the newest ones. */
const SHOWN = 200;

export type ChatView = { messages: ChatMessageView[]; proposals: ProposalView[] };

/** Your chat in a project, oldest first, with the proposals made in it. Members only. */
@QueryHandler(GetChatQuery)
export class GetChatHandler implements IQueryHandler<GetChatQuery, ChatView> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly access: ProjectAccessService,
  ) {}

  async execute({ user, projectId }: GetChatQuery): Promise<ChatView> {
    const { project } = await this.access.check(projectId, { user, shareToken: null }, 'viewer');
    const where = { projectId: project.id, userId: user.id };
    const messages = await this.dataSource.getRepository(AiMessageEntity).find({ where, order: { createdAt: 'DESC' }, take: SHOWN });
    const proposals = await this.dataSource.getRepository(AiProposalEntity).find({ where, order: { createdAt: 'ASC' } });
    return { messages: messages.reverse().map(messageView), proposals: proposals.map(proposalView) };
  }
}
