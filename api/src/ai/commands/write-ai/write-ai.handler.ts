import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { extractJson, ImportError } from '@paperclip/core/exchange';
import type { Board } from '@paperclip/core/model';
import { cleanText, OpError } from '@paperclip/core/ops';
import { fillPrompt, promptVariables, targetCapsules, usesVariable, type PromptTarget } from '@paperclip/core/prompts';
import type { CiteSource } from '@paperclip/core/writing';
import { ApiError } from '../../../common/api-error';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { SourceLibraryService } from '../../../sources/source-library.service';
import { WritingPromptsService } from '../../../writing/writing-prompts.service';
import { aiError, AiConnectionsService } from '../../ai-connections.service';
import { writeSystem } from '../../prompts';
import { WriteAiCommand } from './write-ai.command';

export type WriteSuggestion = { capsuleId: string; text?: string; check?: string };
export type WriteAiResult = { answers: 'text' | 'check'; suggestions: WriteSuggestion[]; note: string; model: string };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const MAX_ASK = 1000;

/**
 * A writing prompt run on a block or a section (lot 4): block texts or "to check" notes, as
 * suggestions. Nothing is written: the editor shows them to accept, edit or reject, and an
 * accepted one is an ordinary change, made by the person. A whole piece runs section by
 * section from the browser, each section one request.
 */
@CommandHandler(WriteAiCommand)
export class WriteAiHandler implements ICommandHandler<WriteAiCommand, WriteAiResult> {
  constructor(
    private readonly access: ProjectAccessService,
    private readonly connections: AiConnectionsService,
    private readonly library: SourceLibraryService,
    private readonly prompts: WritingPromptsService,
  ) {}

  async execute({ user, projectId, body }: WriteAiCommand): Promise<WriteAiResult> {
    // Editors only: the suggestions are changes to the piece.
    const { project } = await this.access.check(projectId, { user, shareToken: null }, 'editor');
    const prompt = await this.prompts.resolve(user.id, project.id, body.prompt);
    if (prompt.answers === 'chat') throw new ApiError('INVALID_REQUEST', 'This prompt is a message to the chat: send it there.');
    const board = JSON.parse(project.state) as Board;

    const t = isObj(body.target) ? body.target : {};
    let target: PromptTarget;
    if (typeof t.block === 'string') {
      if (!board.capsules.some((c) => c.id === t.block)) throw new ApiError('INVALID_REQUEST', 'That capsule no longer exists.');
      target = { kind: 'block', capsuleId: t.block };
    } else if (typeof t.topic === 'string') {
      if (!board.topics.some((x) => x.id === t.topic)) throw new ApiError('INVALID_REQUEST', 'That section no longer exists.');
      target = { kind: 'topic', topicId: t.topic };
    } else throw new ApiError('INVALID_REQUEST', 'Say which block or section to run the prompt on.');
    // A prompt for the whole piece runs section by section.
    const offered = target.kind === 'block' ? prompt.scope.includes('block') : prompt.scope.includes('topic') || prompt.scope.includes('piece');
    if (!offered) throw new ApiError('INVALID_REQUEST', `“${prompt.name}” does not run on a ${target.kind === 'block' ? 'block' : 'section'}.`);
    const capsules = targetCapsules(board, target);
    if (!capsules.length) throw new ApiError('INVALID_REQUEST', 'This section has no capsules yet.');

    const sources = new Map<string, CiteSource>((await this.library.projectSources(project.id)).map((s) => [s.id, s]));
    const vars = promptVariables(board, sources, target);
    let task = fillPrompt(prompt.body, vars);
    // The capsules and their ids always go along: the answer names them.
    if (!usesVariable(prompt.body, 'capsules')) task += `\n\n${vars.capsules}`;
    const ask = typeof body.ask === 'string' ? body.ask.trim() : '';
    if (ask.length > MAX_ASK) throw new ApiError('INVALID_REQUEST', `Say it in at most ${MAX_ASK} characters.`);
    if (ask) task += `\n\nThe writer adds:\n<<<\n${ask}\n>>>`;

    const answers = prompt.answers;
    const { row, ai } = await this.connections.resolve(user.id, typeof body.connectionId === 'string' ? body.connectionId : null);
    let answer: string;
    try {
      answer = await ai.json({ system: writeSystem(answers), prompt: task, signal: AbortSignal.timeout(180_000), maxTokens: 8000 });
    } catch (e) {
      throw aiError(e);
    }
    await this.connections.touch(row.id);

    let raw: unknown;
    try {
      raw = extractJson(answer);
    } catch (e) {
      if (e instanceof ImportError) throw new ApiError('AI_BAD_REQUEST', `The AI's answer could not be read: ${e.message}`);
      throw e;
    }
    const list = isObj(raw) ? (answers === 'text' ? raw.blocks : raw.checks) : raw;
    const allowed = new Set(capsules.map((c) => c.id));
    const seen = new Set<string>();
    const suggestions: WriteSuggestion[] = [];
    for (const item of Array.isArray(list) ? list : []) {
      if (!isObj(item) || typeof item.id !== 'string' || !allowed.has(item.id) || seen.has(item.id)) continue;
      const value = answers === 'text' ? item.text : item.check;
      try {
        const clean = cleanText(answers === 'text' ? 'text' : 'check', value);
        if (!clean) continue;
        seen.add(item.id);
        suggestions.push(answers === 'text' ? { capsuleId: item.id, text: clean } : { capsuleId: item.id, check: clean });
      } catch (e) {
        if (!(e instanceof OpError)) throw e;
      }
    }
    // A check that finds nothing is an answer; a draft with no text is not.
    if (!suggestions.length && answers === 'text') throw new ApiError('AI_BAD_REQUEST', 'The AI wrote nothing for these blocks. Try again, or another model.');
    // In board order, whatever order the AI answered in.
    const order = new Map(capsules.map((c, i) => [c.id, i]));
    suggestions.sort((a, b) => order.get(a.capsuleId)! - order.get(b.capsuleId)!);
    const note = isObj(raw) && typeof raw.note === 'string' ? raw.note.trim().slice(0, 500) : '';
    return { answers, suggestions, note, model: row.model };
  }
}
