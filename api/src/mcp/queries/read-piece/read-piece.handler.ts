import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import type { Board } from '@paperclip/core/model';
import { pieceMarkdown } from '@paperclip/core/piece-markdown';
import { assemblePiece, figureNumbers, numberedCaption, type CiteSource, type Piece, type PieceBlock } from '@paperclip/core/writing';
import { ApiError } from '../../../common/api-error';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { SourceLibraryService } from '../../../sources/source-library.service';
import { ReadPieceQuery } from './read-piece.query';

/** Past this, the whole piece is read section by section. */
const MAX_CHARS = 120_000;

/** A figure in words: an AI app reads the text, not the picture. */
function figureInWords(piece: Piece): (b: PieceBlock) => string | null {
  const numbers = figureNumbers(piece);
  return (b) => {
    if (!b.figure) return null;
    const c = b.capsule;
    const what = b.figure.kind === 'chart' && c.chart
      ? `A ${c.chart.kind} chart${c.chart.title ? `, “${c.chart.title}”` : ''}${c.chart.y.length ? `, of ${c.chart.y.join(', ')}` : ''}`
      : `A picture: ${c.title}`;
    // Lot 36: its number, and how the text refers to it.
    const n = numbers.get(c.id);
    const caption = numberedCaption(piece, b, n, b.figure.kind === 'image' ? b.figure.caption : '');
    return `*[${what}; figure ${n}, referred to as {fig:${c.id}}]*${caption ? `\n${caption}` : ''}`;
  };
}

/** Lot 36: what the piece's checks found, for the app to put right. */
function checksOf(piece: Piece, topicId: string | undefined): string {
  const ids = topicId ? new Set(piece.sections.filter((s) => s.topic.id === topicId).flatMap((s) => s.blocks.map((b) => b.capsule.id))) : null;
  const list = piece.checks.filter((c) => !ids || !c.capsuleId || ids.has(c.capsuleId));
  return list.length ? `\n## Checks\n${list.map((c) => `- ${c.capsuleId ? `${c.capsuleId}: ` : ''}${c.message}`).join('\n')}\n` : '';
}

/**
 * Lot 32: the piece as the Markdown export writes it (core's `pieceMarkdown`), with each
 * block after a comment naming its capsule, figures in words. A piece too long to read at
 * once answers its sections and their length instead, to read one by one.
 */
@QueryHandler(ReadPieceQuery)
export class ReadPieceHandler implements IQueryHandler<ReadPieceQuery, string> {
  constructor(
    private readonly access: ProjectAccessService,
    private readonly library: SourceLibraryService,
  ) {}

  async execute({ user, projectId, topicId }: ReadPieceQuery): Promise<string> {
    const { project } = await this.access.check(projectId, { user, shareToken: null }, 'viewer');
    const board = JSON.parse(project.state) as Board;
    if (topicId && !board.topics.some((t) => t.id === topicId)) throw new ApiError('NOT_FOUND', `There is no topic "${topicId}". The topic ids are: ${board.topics.map((t) => t.id).join(', ')}.`);
    const sources = new Map<string, CiteSource>((await this.library.projectSources(project.id)).map((s) => [s.id, s]));
    const piece = assemblePiece(board, sources);
    if (!piece.sections.some((s) => s.blocks.length)) return 'Nothing is written yet: the piece is the text and the figures of the capsules in its topics.';
    const text = pieceMarkdown(piece, project.title, figureInWords(piece), { section: topicId, capsuleIds: true }) + checksOf(piece, topicId);
    if (topicId || text.length <= MAX_CHARS) return text;
    const sections = piece.sections.filter((s) => s.blocks.length).map((s) => `- ${s.topic.id}: ${s.title} (${s.words} words)`);
    return `The piece is too long to read at once (${piece.words} words). Read it section by section with read_piece and topicId:\n${sections.join('\n')}`;
  }
}
