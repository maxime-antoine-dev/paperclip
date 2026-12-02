import { randomBytes } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import type { Actor, Board } from '@paperclip/core/model';
import { ApiError } from '../../../common/api-error';
import { nowIso } from '../../../common/ids';
import { actorOf } from '../../../common/session/session-user';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { QuotaService } from '../../../quota/quota.service';
import { WriteBudget } from '../../../quota/write-budget.service';
import { AiBoardService } from '../../ai-board.service';
import { aiError, AiConnectionsService } from '../../ai-connections.service';
import { messageView, proposalView, type ChatEvent } from '../../chat-views';
import { AiMessageEntity } from '../../entities/ai-message.entity';
import { AiProposalEntity } from '../../entities/ai-proposal.entity';
import { EventQueue } from '../../event-queue';
import type { ToolOutcome, ToolSpec } from '../../providers/provider';
import { chatSystem, OPS_GUIDE } from '../../prompts';
import { SendChatMessageCommand } from './send-chat-message.command';

/** The earlier messages sent along with a question. */
const HISTORY = 30;
const MAX_QUESTION = 8000;

const id = (prefix: string) => `${prefix}_${randomBytes(9).toString('base64url')}`;

const TOOLS: Record<'read' | 'search' | 'propose', ToolSpec> = {
  read: {
    name: 'read_capsules',
    description: 'Reads capsules of this board in full: every field, untruncated.',
    schema: { type: 'object', properties: { ids: { type: 'array', items: { type: 'string' }, description: 'Capsule ids, at most 50.' } }, required: ['ids'] },
  },
  search: {
    name: 'search_library',
    description: "Searches the person's source library. Every word must appear in the source (title, authors, year, journal, identifiers, tags, note). Gives each source's id, to cite it.",
    schema: { type: 'object', properties: { query: { type: 'string', description: 'A few words; empty lists the newest sources.' } }, required: ['query'] },
  },
  propose: {
    name: 'propose_changes',
    description: `Proposes changes to the board. They are shown to the person as one card, and applied only if they accept it.\n${OPS_GUIDE}`,
    schema: {
      type: 'object',
      properties: {
        summary: { type: 'string', description: 'One sentence: what the changes do, for the card.' },
        changes: { type: 'array', items: { type: 'object' }, description: 'The operations, in order.' },
      },
      required: ['summary', 'changes'],
    },
  },
};

/** One answer at a time per person and project: a second question waits for the first. */
const running = new Set<string>();

/**
 * Asks the person's AI about a project. The question is saved, then the answer streams:
 * its text, what it looks up, and the proposals it makes. The answer is saved as it ends,
 * however it ends (done, refused, stopped, failed). Only members chat, and only editors
 * are offered proposals.
 */
@CommandHandler(SendChatMessageCommand)
export class SendChatMessageHandler implements ICommandHandler<SendChatMessageCommand, AsyncIterable<ChatEvent>> {
  private readonly logger = new Logger('ai');

  constructor(
    private readonly dataSource: DataSource,
    private readonly access: ProjectAccessService,
    private readonly connections: AiConnectionsService,
    private readonly boards: AiBoardService,
    private readonly quota: QuotaService,
    private readonly budget: WriteBudget,
  ) {}

  async execute({ user, projectId, body, signal }: SendChatMessageCommand): Promise<AsyncIterable<ChatEvent>> {
    const text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!text) throw new ApiError('INVALID_REQUEST', 'Write a question.');
    if (text.length > MAX_QUESTION) throw new ApiError('INVALID_REQUEST', `A question is at most ${MAX_QUESTION} characters.`);
    // Members only: someone holding a share link has no chat of their own on this project.
    const { project, role } = await this.access.check(projectId, { user, shareToken: null }, 'viewer');
    // Lot 12: a chat counts for the project's owner (the question and the answer), so it is
    // refused well over their quota; the question counts against the asker's hour.
    await this.quota.assertRoom(project.ownerId, project.ownerId === user.id ? 'yours' : 'project');
    const lock = `${project.id}/${user.id}`;
    if (running.has(lock)) throw new ApiError('AI_BUSY', 'The AI is still answering your last question.');
    const giveBack = this.budget.spend(user.id, Buffer.byteLength(text));
    // Taken before anything is awaited, so a second request sent at once is refused.
    running.add(lock);

    try {
      const { row: connection, ai, actor } = await this.connections.resolve(user.id, typeof body.connectionId === 'string' ? body.connectionId : null);
      const board = JSON.parse(project.state) as Board;
      const canEdit = role !== 'viewer';
      const history = await this.dataSource.getRepository(AiMessageEntity).find({
        where: { projectId: project.id, userId: user.id }, order: { createdAt: 'DESC' }, take: HISTORY,
      });
      // Everything that can fail before the AI starts runs before the question is saved, so a
      // failure leaves no answer marked running.
      const outline = await this.boards.outline(project.id, board);
      const person = actorOf(user).name;
      const system = chatSystem({ person, project: project.title, outline: outline.text, truncated: outline.truncated, canEdit });
      const at = nowIso();
      const question = { id: id('msg'), projectId: project.id, userId: user.id, role: 'user' as const, text, actor: null, stop: null, createdAt: at };
      const answer = {
        id: id('msg'), projectId: project.id, userId: user.id, role: 'assistant' as const, text: '',
        actor: JSON.stringify(actor), stop: 'running', createdAt: new Date(Date.parse(at) + 1).toISOString(),
      };
      await this.dataSource.transaction(async (m) => {
        await m.insert(AiMessageEntity, question);
        await m.insert(AiMessageEntity, answer);
      });

      const turns = history.reverse()
        .filter((h) => h.text && !(h.role === 'assistant' && h.stop === 'running'))
        .map((h) => ({ role: h.role, text: h.text }));
      while (turns.length && turns[0].role !== 'user') turns.shift();
      turns.push({ role: 'user', text });

      const queue = new EventQueue<ChatEvent>();
      queue.push({ type: 'start', question: messageView(question), answerId: answer.id });
      let written = '';
      const run = ai.chat({
        system, turns, signal,
        tools: canEdit ? [TOOLS.read, TOOLS.search, TOOLS.propose] : [TOOLS.read, TOOLS.search],
        onText: (delta) => { written += delta; queue.push({ type: 'text', text: delta }); },
        runTool: (name, input) => this.tool(name, input, { board, projectId: project.id, userId: user.id, actor, canEdit, answerId: answer.id, queue }),
      });
      void run.then(
        async (r) => {
          await this.finish(answer.id, r.text || written, r.stop === 'done' ? null : r.stop, queue);
          await this.connections.touch(connection.id);
        },
        async (e: unknown) => {
          const stopped = signal.aborted;
          const err = stopped ? null : aiError(e);
          const message = err instanceof ApiError ? err.message : 'The answer failed. Try again.';
          if (!stopped) queue.push({ type: 'error', code: err instanceof ApiError ? err.code : 'SERVER_ERROR', message });
          await this.finish(answer.id, written, stopped ? 'stopped' : `error: ${message}`, queue);
        },
      ).catch((e: unknown) => {
        // Saving the answer failed: the stream still ends, and the client reloads the chat.
        this.logger.error(`Saving an AI answer failed: ${e instanceof Error ? e.message : String(e)}`);
      }).finally(() => {
        running.delete(lock);
        queue.end();
      });
      return queue;
    } catch (e) {
      running.delete(lock);
      // Failed before the question was saved: it does not count.
      giveBack();
      throw e;
    }
  }

  private async finish(answerId: string, text: string, stop: string | null, queue: EventQueue<ChatEvent>): Promise<void> {
    const row = await this.dataSource.transaction(async (m) => {
      await m.update(AiMessageEntity, { id: answerId }, { text, stop });
      return m.findOneBy(AiMessageEntity, { id: answerId });
    });
    if (row) queue.push({ type: 'done', answer: messageView(row) });
  }

  private async tool(
    name: string,
    input: unknown,
    ctx: { board: Board; projectId: string; userId: string; actor: Actor; canEdit: boolean; answerId: string; queue: EventQueue<ChatEvent> },
  ): Promise<ToolOutcome> {
    const args = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
    switch (name) {
      case 'read_capsules': {
        const n = Array.isArray(args.ids) ? args.ids.length : 0;
        ctx.queue.push({ type: 'tool', label: `Reading ${n === 1 ? 'a capsule' : `${n} capsules`}` });
        return { content: this.boards.readCapsules(ctx.board, args.ids) };
      }
      case 'search_library': {
        const q = typeof args.query === 'string' ? args.query.slice(0, 200) : '';
        ctx.queue.push({ type: 'tool', label: q ? `Searching your library for “${q}”` : 'Looking through your library' });
        return { content: await this.boards.searchLibrary(ctx.userId, q) };
      }
      case 'propose_changes': {
        if (!ctx.canEdit) return { content: 'This person can only view the board: changes cannot be proposed.', isError: true };
        const summary = typeof args.summary === 'string' ? args.summary.trim().slice(0, 300) : '';
        const checked = await this.boards.check(ctx.board, args.changes, ctx);
        if ('problems' in checked) return { content: `Nothing was proposed. Fix these and propose again:\n${checked.problems.join('\n')}`, isError: true };
        const row = await this.dataSource.transaction(async (m) => {
          const entity = m.create(AiProposalEntity, {
            id: id('prop'), projectId: ctx.projectId, userId: ctx.userId, messageId: ctx.answerId, actor: JSON.stringify(ctx.actor),
            summary: summary || checked.lines[0], ops: JSON.stringify(checked.ops), lines: JSON.stringify(checked.lines),
            status: 'pending', problems: null, createdAt: nowIso(), decidedAt: null,
          });
          await m.insert(AiProposalEntity, entity);
          return entity;
        });
        ctx.queue.push({ type: 'proposal', proposal: proposalView(row) });
        return { content: `Proposal shown to the person as a card with ${checked.lines.length} change(s); they accept or reject it. Do not list the changes again.` };
      }
      default:
        return { content: `There is no tool named ${name}.`, isError: true };
    }
  }
}
