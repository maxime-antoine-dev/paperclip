import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { Board } from '@paperclip/core/model';
import { assemblePiece, authorsOf, CITATION_STYLES, PIECE_LANGS, presetOf, writingOf } from '@paperclip/core/writing';
import { AiBoardService } from '../../../ai/ai-board.service';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { ReadBoardQuery } from './read-board.query';

@QueryHandler(ReadBoardQuery)
export class ReadBoardHandler implements IQueryHandler<ReadBoardQuery, string> {
  constructor(
    private readonly access: ProjectAccessService,
    private readonly boards: AiBoardService,
  ) {}

  async execute({ user, projectId, capsuleIds }: ReadBoardQuery): Promise<string> {
    const { project, role } = await this.access.check(projectId, { user, shareToken: null }, 'viewer');
    const board = JSON.parse(project.state) as Board;
    if (capsuleIds?.length) return this.boards.readCapsules(board, capsuleIds);
    const { text, truncated } = await this.boards.outline(project.id, board);
    // Lot 32: what the piece is, so an app writes it as the person set it up.
    const w = writingOf(board);
    const words = assemblePiece(board, new Map(), { all: true }).words;
    const head = [
      `# ${project.title} (project ${project.id})`,
      `You are ${role === 'viewer' ? 'a viewer: you can read this board, not change it' : `${role === 'owner' ? 'the owner' : 'an editor'}: change_board changes it`}.`,
      `The piece: ${presetOf(w.preset).label.toLowerCase()}, written in ${PIECE_LANGS.find((l) => l.id === w.language)?.label ?? w.language}, citations as ${(CITATION_STYLES.find((c) => c.id === w.citations)?.label ?? w.citations).toLowerCase()}; ${words} words written${w.length ? ` of about ${w.length} aimed at` : ''}. Style notes: ${w.style ? w.style.replace(/\s+/g, ' ') : 'none'}. read_piece reads it as a text; list_prompts and writing_brief give the person's writing prompts.`,
      // Lot 36: the front matter, set with updateWriting.
      `Under the title: ${[w.subtitle ? `subtitle “${w.subtitle}”` : '', authorsOf(w).length ? `authors ${JSON.stringify(authorsOf(w))}` : '', w.abstract ? `an abstract (${w.abstract.length} characters; read_piece shows it)` : ''].filter(Boolean).join(', ') || 'no subtitle, authors or abstract yet'}.`,
            truncated ? 'Details are cut short: read capsules in full with read_board and their ids.' : '',
    ].filter(Boolean);
    return `${head.join('\n')}\n\n${text}`;
  }
}
