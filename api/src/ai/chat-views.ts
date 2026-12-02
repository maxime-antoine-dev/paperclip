import type { Actor } from '@paperclip/core/model';
import type { AiMessageEntity } from './entities/ai-message.entity';
import type { AiProposalEntity } from './entities/ai-proposal.entity';

export type ChatMessageView = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  /** For an answer: the AI that gave it. */
  actor: Actor | null;
  /** Why an answer stopped early, or null: refused, limit, steps, stopped, running, or "error: ...". */
  stop: string | null;
  createdAt: string;
};

export type ProposalView = {
  id: string;
  messageId: string | null;
  summary: string;
  lines: string[];
  status: 'pending' | 'accepted' | 'rejected';
  problems: string[];
  actor: Actor;
  createdAt: string;
  decidedAt: string | null;
};

export const messageView = (r: AiMessageEntity): ChatMessageView => ({
  id: r.id, role: r.role, text: r.text, actor: r.actor ? (JSON.parse(r.actor) as Actor) : null, stop: r.stop, createdAt: r.createdAt,
});

export const proposalView = (r: AiProposalEntity): ProposalView => ({
  id: r.id, messageId: r.messageId, summary: r.summary, lines: JSON.parse(r.lines) as string[], status: r.status,
  problems: r.problems ? (JSON.parse(r.problems) as string[]) : [], actor: JSON.parse(r.actor) as Actor,
  createdAt: r.createdAt, decidedAt: r.decidedAt,
});

/** What the chat route streams, one Server-Sent Event each. */
export type ChatEvent =
  | { type: 'start'; question: ChatMessageView; answerId: string }
  | { type: 'text'; text: string }
  | { type: 'tool'; label: string }
  | { type: 'proposal'; proposal: ProposalView }
  | { type: 'done'; answer: ChatMessageView }
  | { type: 'error'; code: string; message: string };
