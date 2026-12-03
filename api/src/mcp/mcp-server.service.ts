import { Inject, Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { CommandBus, EventBus, QueryBus } from '@nestjs/cqrs';
import { createMcpHandler, McpServer, type CallToolResult, type McpHttpHandler, type McpRequestContext } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { LAYOUT_GUIDE } from '@paperclip/core/layout';
import { BUILT_IN_PROMPTS } from '@paperclip/core/prompts';
import { PRESETS } from '@paperclip/core/writing';
import { SOURCE_KINDS, type Source } from '@paperclip/core/sources';
import { CHART_FORMAT, OPS_GUIDE } from '../ai/prompts';
import { ApiError } from '../common/api-error';
import { AddCommentCommand } from '../comments/commands/add-comment/add-comment.command';
import { ResolveCommentCommand } from '../comments/commands/resolve-comment/resolve-comment.command';
import type { CommentList } from '../comments/comments.types';
import { ListCommentsQuery } from '../comments/queries/list-comments/list-comments.query';
import { CONFIG, type Config } from '../config/config';
import { CreateProjectCommand } from '../projects/commands/create-project/create-project.command';
import type { ProjectCreatedDto, ProjectListDto } from '../projects/dto/project.dto';
import { RenameProjectCommand } from '../projects/commands/rename-project/rename-project.command';
import { SearchCapsulesQuery } from '../search/queries/search-capsules/search-capsules.query';
import type { SearchResult } from '../search/search.types';
import { ListPromptsQuery } from '../writing/queries/list-prompts/list-prompts.query';
import type { PromptDto } from '../writing/dto/prompt.dto';
import { ListProjectsQuery } from '../projects/queries/list-projects/list-projects.query';
import { AddSourceCommand } from '../sources/commands/add-source/add-source.command';
import { AddDatasetCommand } from './commands/add-dataset/add-dataset.command';
import type { AddedDataset } from './commands/add-dataset/add-dataset.handler';
import { AddImageCommand } from './commands/add-image/add-image.command';
import { ChangeBoardCommand } from './commands/change-board/change-board.command';
import type { ChangeBoardResult } from './commands/change-board/change-board.handler';
import { FinishRequestCommand } from './commands/finish-request/finish-request.command';
import { MakeChartCommand } from './commands/make-chart/make-chart.command';
import { AppAtWorkEvent } from './events/app-at-work.event';
import type { FileRef } from './file-ref';
import { ReadDatasetQuery } from './queries/read-dataset/read-dataset.query';
import { ReadLayoutQuery } from './queries/read-layout/read-layout.query';
import type { AppUser } from './queries/get-app-user/get-app-user.handler';
import { ListRequestsQuery } from './queries/list-requests/list-requests.query';
import { ReadPieceQuery } from './queries/read-piece/read-piece.query';
import { ReadSourceQuery } from './queries/read-source/read-source.query';
import { ReadSourceTextCommand } from '../sources/commands/read-source-text/read-source-text.command';
import { WritingBriefQuery } from './queries/writing-brief/writing-brief.query';
import { ReadBoardQuery } from './queries/read-board/read-board.query';
import { SearchLibraryQuery } from './queries/search-library/search-library.query';

const VERSION = '1';

const INSTRUCTIONS = `paperclip is a research board for writing: each project is a piece of writing, its topics are the sections, and each capsule is one piece of material (a quote, an event, a study, a figure, an idea, a text to write) with a status. The person also keeps a library of sources that capsules cite.
Start with list_projects, then read_board. Before changing a board, tell the person what you will change. To cite a source, find it with search_library first, or add it with add_source. read_source reads a source's document (a PDF, a book, a text): check a quote or a figure against its page before writing it.
A capsule's written text (its "text") is Markdown: "## " and "### " make headings inside a section, and ^[the note's text] makes a numbered note at the foot of the page.
The piece's look (fonts, sizes, colours of each type of text, the page, its numbers, header, footer and table of contents) is read with read_layout and changed with set_layout.
A picture for a capsule goes in with add_image, a table (CSV, TSV or JSON) into the library with add_dataset: both take a file the person gave you in the conversation, or an https link. make_chart draws a chart on a capsule from a table of the library; read_dataset shows a table's columns first.
To write or review the piece, read it with read_piece; list_prompts and writing_brief give the person's own writing prompts (drafts, checks, a change of tone...) filled for a block, a section or the piece, with how to save the answer. search_boards finds capsules across all their projects.
The person leaves requests for you on capsules ("find a source", "write it up"): list_requests gives those waiting. Do each one, then finish_request with what you did. When the person asks for a review, prefer add_comment on the capsules concerned to rewriting them; read_comments shows what people said, and resolve_comment closes one you dealt with.`;

const text = (t: string): CallToolResult => ({ content: [{ type: 'text', text: t }] });
const failure = (t: string): CallToolResult => ({ content: [{ type: 'text', text: t }], isError: true });

const list = (lines: readonly string[]) => lines.map((l) => `- ${l}`).join('\n');

/**
 * What a checked change of the board did, as change_board answers it: what changed, what
 * was refused, what the changes leave to put right (lot 30), and where to see it.
 */
const changed = (r: ChangeBoardResult, link: string): CallToolResult => {
  if (!r.applied.length) return failure(`Nothing was changed:\n${r.problems.join('\n')}`);
  const parts = [`Changed:\n${list(r.applied)}`];
  if (r.problems.length) parts.push(`Not changed:\n${list(r.problems)}`);
  if (r.warnings.length) parts.push(`To put right (nothing was refused for it; tell the person if you leave it):\n${list(r.warnings)}`);
  parts.push(`See it in paperclip: ${link}`);
  return text(parts.join('\n'));
};

/**
 * A file the person gave the app in the conversation: ChatGPT passes the fields listed in
 * the tool's `openai/fileParams` as an object with a short-lived download link (lot 25).
 */
const FILE_PARAM = z.object({
  download_url: z.string().describe('Where the file can be downloaded.'),
  file_id: z.string().optional(),
  mime_type: z.string().optional(),
  file_name: z.string().optional(),
}).describe('A file the person gave you in the conversation.');
const FILE_URL = z.string().max(2000).describe('An https link to the file on the web, when it is not a file of the conversation. Never invent one.');
const FILE_META = { 'openai/fileParams': ['file'] };

function fileRefOf(file: { download_url: string; file_name?: string } | undefined, fileUrl: string | undefined): FileRef | null {
  if (file && fileUrl) throw new ApiError('INVALID_REQUEST', 'Give the file or a link to it, not both.');
  if (file) return { link: file.download_url, ...(file.file_name ? { name: file.file_name } : {}) };
  return fileUrl ? { link: fileUrl } : null;
}

/**
 * paperclip as an MCP server (lot 3): the tools an AI app (Claude, ChatGPT...) gets once
 * someone connects it to their account. A fresh server per request, built for the person
 * and the app the token names; every tool dispatches a query or command, so the app goes
 * through the same access checks as the web app.
 */
@Injectable()
export class McpServerService implements OnApplicationShutdown {
  private readonly logger = new Logger('mcp');
  readonly handler: McpHttpHandler;

  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
    private readonly events: EventBus,
    @Inject(CONFIG) private readonly config: Config,
  ) {
    // 'stateless' also serves clients on the 2025 protocol, which most apps still speak.
    this.handler = createMcpHandler((ctx) => this.server(ctx), {
      legacy: 'stateless',
      onerror: (e) => this.logger.warn(`MCP request failed: ${e.message}`),
    });
  }

  async onApplicationShutdown(): Promise<void> {
    await this.handler.close();
  }

  private server(ctx: McpRequestContext): McpServer {
    const who = ctx.authInfo?.extra?.appUser as AppUser | undefined;
    const server = new McpServer({ name: 'paperclip', version: VERSION }, { instructions: INSTRUCTIONS });
    if (!who) return server;
    const { user, app } = who;

    /**
     * Runs a tool, turning the errors a person would see into a tool error the AI can read.
     * With a project, an answer that worked shows the app on its board for a while (lot 30).
     */
    const run = async (work: () => Promise<CallToolResult>, projectId?: string): Promise<CallToolResult> => {
      try {
        const r = await work();
        if (projectId && !r.isError) this.events.publish(new AppAtWorkEvent(projectId, app.clientId, app.name));
        return r;
      } catch (e) {
        if (e instanceof ApiError) return failure(e.message);
        this.logger.error(e instanceof Error ? (e.stack ?? e.message) : String(e));
        return failure('Something went wrong on the paperclip server.');
      }
    };

    /** Lot 30: where the person sees a project, or a capsule of it, in paperclip. */
    const linkTo = (projectId: string, capsuleId?: string) =>
      `${this.config.appUrl}/p/${encodeURIComponent(projectId)}${capsuleId ? `?capsule=${encodeURIComponent(capsuleId)}` : ''}`;

    server.registerTool('list_projects', {
      title: 'List projects',
      description: 'Lists the projects this person can open: id, title, their role (owner, editor or viewer) and when each last changed, most recent first.',
      annotations: { readOnlyHint: true, openWorldHint: false },
    }, () => run(async () => {
      const r = await this.queries.execute<ListProjectsQuery, ProjectListDto>(new ListProjectsQuery(user.id));
      if (!r.projects.length) return text('No projects yet. create_project starts one.');
      return text(JSON.stringify(r.projects.map((p) => ({ id: p.id, title: p.title, role: p.role, updatedAt: p.updatedAt, owner: p.owner.name || p.owner.email })), null, 1));
    }));

    server.registerTool('read_board', {
      title: 'Read a board',
      description: 'Reads a project\'s board: its topics in order, each with its capsules (id, kind, status, title, the start of the detail, the source cited). With capsuleIds, reads those capsules in full instead.',
      inputSchema: z.object({
        projectId: z.string().describe('The project id, from list_projects.'),
        capsuleIds: z.array(z.string()).max(50).optional().describe('Capsules to read in full, at most 50.'),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    }, ({ projectId, capsuleIds }) => run(async () => {
      const board = await this.queries.execute<ReadBoardQuery, string>(new ReadBoardQuery(user, projectId, capsuleIds));
      // The link apart: capsules read in full are JSON, which stays JSON.
      return { content: [{ type: 'text', text: board }, { type: 'text', text: `See it in paperclip: ${linkTo(projectId, capsuleIds?.length === 1 ? capsuleIds[0] : undefined)}` }] };
    }, projectId));

    server.registerTool('search_library', {
      title: 'Search the library',
      description: "Searches the person's source library. Every word must appear in the source (title, authors, year, journal, identifiers, tags, note). Gives each source's id, to cite it on a capsule. Also the passages of their documents (PDF, Word, EPUB, text) holding every word, with the page: read_source reads them.",
      inputSchema: z.object({ query: z.string().describe('A few words; empty lists the newest sources.') }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    }, ({ query }) => run(async () => text(await this.queries.execute<SearchLibraryQuery, string>(new SearchLibraryQuery(user.id, query)))));

    // Lot 33: a source's document, read.
    server.registerTool('read_source', {
      title: 'Read a source',
      description: 'Reads a source of the library: its citation fields, and the text of its document (PDF page by page, Word and text in parts, EPUB by chapter): the first pages, the pages asked for, or the passages holding some words (find), with their page. Check a quote or a figure against its page before you write it; cite the page with the capsule\'s locator. With projectId, also a source another member of that project added.',
      inputSchema: z.object({
        sourceId: z.string().describe('The source id, from search_library or read_board.'),
        projectId: z.string().optional().describe('A project that cites the source, from list_projects.'),
        pages: z.string().max(100).optional().describe('Which pages: "12", "12-14" or "3, 7-8" (30 at most).'),
        find: z.string().max(200).optional().describe('Words to find in the document: the passages holding them all, with their page.'),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    }, ({ sourceId, projectId, pages, find }) => run(async () => {
      // A document stored before lot 33, or not read yet, is read first.
      await this.commands.execute(new ReadSourceTextCommand(user, sourceId, projectId));
      return text(await this.queries.execute<ReadSourceQuery, string>(new ReadSourceQuery(user, sourceId, projectId, pages, find)));
    }));

    server.registerTool('change_board', {
      title: 'Change a board',
      description: `Changes a project's board, as the person (editors and owners only). The changes are checked first: if one is wrong, none applies and the problems are listed. Applied changes show in the board's history as made by this app.\n${OPS_GUIDE}`,
      inputSchema: z.object({
        projectId: z.string().describe('The project id, from list_projects.'),
        changes: z.array(z.record(z.string(), z.unknown())).min(1).max(100).describe('The operations, in order.'),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false },
    }, ({ projectId, changes }) => run(async () => {
      const r = await this.commands.execute<ChangeBoardCommand, ChangeBoardResult>(new ChangeBoardCommand(user, app, projectId, changes));
      return changed(r, linkTo(projectId));
    }, projectId));

    server.registerTool('add_source', {
      title: 'Add a source',
      description: `Adds a source to the person's library, or finds the one already there with the same DOI, ISBN or link. Gives its id, to cite it on a capsule. Only fill in what you are sure of: never invent a DOI, an ISBN, pages or a link.`,
      inputSchema: z.object({
        kind: z.enum(SOURCE_KINDS.map((k) => k.id) as [string, ...string[]]).optional(),
        title: z.string().max(500),
        authors: z.array(z.string()).max(50).optional().describe('One name per entry, like "Arendt, Hannah".'),
        year: z.number().int().optional(),
        publishedIn: z.string().optional().describe('The journal, newspaper or website, or the book a chapter is in.'),
        publisher: z.string().optional(),
        doi: z.string().optional(),
        isbn: z.string().optional(),
        url: z.string().optional(),
        pages: z.string().optional(),
        note: z.string().max(4000).optional().describe("The person's own note on the source."),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    }, (fields) => run(async () => {
      const r = await this.commands.execute<AddSourceCommand, { source: Source; reused: boolean }>(
        new AddSourceCommand(user, { source: fields, reuse: true }, false, undefined),
      );
      return text(`${r.reused ? 'Already in the library' : 'Added'}: “${r.source.title}”, id ${r.source.id}.`);
    }));

    server.registerTool('create_project', {
      title: 'Create a project',
      description: `Starts a new project owned by the person, and gives its id. Its board starts empty, or with the topics of a preset, which also sets how the piece is exported: ${PRESETS.map((t) => `${t.id} (${t.label.toLowerCase()}${t.topics.length ? `: ${t.topics.map((x) => x.title).join(', ')}` : ''})`).join('; ')}.`,
      inputSchema: z.object({
        title: z.string().min(1).max(160),
        template: z.enum(PRESETS.map((t) => t.id) as [string, ...string[]]).optional(),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    }, ({ title, template }) => run(async () => {
      const r = await this.commands.execute<CreateProjectCommand, ProjectCreatedDto>(new CreateProjectCommand(user, title, template ?? 'blank'));
      return text(`Created “${r.project.title}”, id ${r.project.id}. See it in paperclip: ${linkTo(r.project.id)}`);
    }));

    // Lot 32: the writing brief.
    server.registerTool('read_piece', {
      title: 'Read the piece',
      description: 'Reads a project\'s piece as a text, as its Markdown export writes it: the sections in order, each block after a comment naming its capsule, figures in words, citations and numbered notes, references. With topicId, one section. A long piece answers its sections, to read one by one.',
      inputSchema: z.object({
        projectId: z.string().describe('The project id, from list_projects.'),
        topicId: z.string().optional().describe('Only this section (a topic id, from read_board).'),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    }, ({ projectId, topicId }) => run(async () => text(await this.queries.execute<ReadPieceQuery, string>(new ReadPieceQuery(user, projectId, topicId))), projectId));

    server.registerTool('list_prompts', {
      title: 'List writing prompts',
      description: 'Lists the writing prompts the person can run on a project: paperclip\'s own (draft, introduction, conclusion, shorter, change of tone, check the sources, outline), theirs, and those shared with the project. Each says where it runs (a block, a section, the whole piece) and what it answers (text, notes to check, or a conversation). writing_brief fills one.',
      inputSchema: z.object({ projectId: z.string().describe('The project id, from list_projects.') }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    }, ({ projectId }) => run(async () => {
      const own = await this.queries.execute<ListPromptsQuery, { prompts: PromptDto[] }>(new ListPromptsQuery(user, projectId));
      const all = [
        ...BUILT_IN_PROMPTS.map((p) => ({ id: p.id, name: p.name, help: p.help, runsOn: p.scope, answers: p.answers, whose: 'paperclip' })),
        ...own.prompts.map((p) => ({ id: p.id, name: p.name, runsOn: p.scope, answers: p.answers, whose: p.mine ? 'the person' : p.owner.name })),
      ];
      return text(JSON.stringify(all, null, 1));
    }, projectId));

    server.registerTool('writing_brief', {
      title: 'Fill a writing prompt',
      description: 'Fills one of the person\'s writing prompts (from list_prompts) for a block (capsuleId), a section (topicId) or the whole piece (neither), from the board: the material, sources, text so far, outline, style and length, with the capsules\' ids and how to save your answer. Then do what it asks, and save with change_board.',
      inputSchema: z.object({
        projectId: z.string().describe('The project id, from list_projects.'),
        promptId: z.string().describe('The prompt id, from list_prompts.'),
        capsuleId: z.string().optional().describe('A block: the capsule id, from read_board.'),
        topicId: z.string().optional().describe('A section: the topic id, from read_board.'),
        ask: z.string().max(1000).optional().describe('What the person adds, in their words.'),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    }, ({ projectId, promptId, capsuleId, topicId, ask }) => run(async () => {
      if (capsuleId && topicId) return failure('Give a block (capsuleId) or a section (topicId), not both.');
      return text(await this.queries.execute<WritingBriefQuery, string>(new WritingBriefQuery(user, projectId, promptId, { capsuleId, topicId }, ask)));
    }, projectId));

    server.registerTool('search_boards', {
      title: 'Search across projects',
      description: 'Finds the capsules that hold some words, or #tags, in every project the person is a member of: each with its project, kind, status, topic and a few words of its text. Every word must be found (in the title, text, detail, notes, source or date).',
      inputSchema: z.object({ query: z.string().min(1).max(200).describe('A few words, or #tags.') }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    }, ({ query }) => run(async () => {
      const r = await this.queries.execute<SearchCapsulesQuery, SearchResult>(new SearchCapsulesQuery(user.id, query));
      if (!r.hits.length) return text('No capsule matches.');
      return text(JSON.stringify(r.hits.map((h) => ({
        projectId: h.project.id, project: h.project.title, capsuleId: h.capsule.id, title: h.capsule.title, kind: h.capsule.type, status: h.capsule.status,
        topic: h.capsule.topic, words: h.snippet || undefined, link: linkTo(h.project.id, h.capsule.id),
      })), null, 1) + (r.more ? '\n(More matched: search with more words.)' : ''));
    }));

    // Lot 31: requests left for an AI, and comments.
    server.registerTool('list_requests', {
      title: 'List requests for the AI',
      description: 'Lists the requests the person left for an AI on capsules ("waiting for AI"), in every project they can edit: the project, the capsule, its topic and what they asked. Do each, then call finish_request.',
      annotations: { readOnlyHint: true, openWorldHint: false },
    }, () => run(async () => text(await this.queries.execute<ListRequestsQuery, string>(new ListRequestsQuery(user)))));

    server.registerTool('finish_request', {
      title: 'Finish a request',
      description: 'Marks a request on a capsule done, once you did what it asked (with change_board, add_source, add_image...), and leaves your answer as a comment on the capsule: what you did, or why you could not. Editors and owners only.',
      inputSchema: z.object({
        projectId: z.string().describe('The project id, from list_requests.'),
        capsuleId: z.string().describe('The capsule id, from list_requests.'),
        reply: z.string().min(1).max(4000).describe('What you did, for the person, in a few sentences (Markdown).'),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    }, ({ projectId, capsuleId, reply }) => run(async () =>
      changed(await this.commands.execute<FinishRequestCommand, ChangeBoardResult>(new FinishRequestCommand(user, app, projectId, capsuleId, reply)), linkTo(projectId, capsuleId)), projectId));

    server.registerTool('read_comments', {
      title: 'Read comments',
      description: 'Reads the comments people left on a project\'s capsules, oldest first: who wrote each (and the app, when an AI app wrote it for them), on which capsule, and whether it is resolved. Open ones only, unless resolved is true.',
      inputSchema: z.object({
        projectId: z.string().describe('The project id, from list_projects.'),
        capsuleId: z.string().optional().describe('Only the comments on this capsule.'),
        resolved: z.boolean().optional().describe('Also the comments resolved already.'),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    }, ({ projectId, capsuleId, resolved }) => run(async () => {
      const r = await this.queries.execute<ListCommentsQuery, CommentList>(new ListCommentsQuery(projectId, { user, shareToken: null }));
      const shown = r.comments.filter((c) => (!capsuleId || c.capsuleId === capsuleId) && (resolved || !c.resolvedAt));
      if (!shown.length) return text(`No ${resolved ? '' : 'open '}comment${capsuleId ? ' on this capsule' : ''}.`);
      return text(JSON.stringify(shown.map((c) => ({
        id: c.id, capsuleId: c.capsuleId, author: c.author.name, via: c.via ?? undefined, body: c.body, createdAt: c.createdAt, resolved: Boolean(c.resolvedAt),
      })), null, 1));
    }, projectId));

    server.registerTool('add_comment', {
      title: 'Comment on a capsule',
      description: 'Leaves a comment on a capsule, as the person, marked as written by this app: a remark, a question, a review note, without changing the capsule. Editors and owners only.',
      inputSchema: z.object({
        projectId: z.string().describe('The project id, from list_projects.'),
        capsuleId: z.string().describe('The capsule id, from read_board.'),
        body: z.string().min(1).max(4000).describe('The comment (Markdown, at most 4000 characters).'),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false },
    }, ({ projectId, capsuleId, body }) => run(async () => {
      await this.commands.execute(new AddCommentCommand(projectId, { user, shareToken: null }, capsuleId, body, app.name));
      return text(`Commented. See it in paperclip: ${linkTo(projectId, capsuleId)}`);
    }, projectId));

    server.registerTool('resolve_comment', {
      title: 'Resolve a comment',
      description: 'Marks a comment resolved, once what it asked is done (or opens it again with resolved false). Editors and owners only.',
      inputSchema: z.object({
        projectId: z.string().describe('The project id, from list_projects.'),
        commentId: z.string().describe('The comment id, from read_comments.'),
        resolved: z.boolean().optional().describe('False opens it again. True by default.'),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    }, ({ projectId, commentId, resolved }) => run(async () => {
      await this.commands.execute(new ResolveCommentCommand(projectId, { user, shareToken: null }, commentId, resolved ?? true));
      return text(`${resolved === false ? 'Opened again' : 'Resolved'}. See it in paperclip: ${linkTo(projectId)}`);
    }, projectId));

    // Lot 25: renaming, pictures, tables and charts.
    server.registerTool('rename_project', {
      title: 'Rename a project',
      description: 'Gives a project a new title (editors and owners). The title is also the piece\'s title.',
      inputSchema: z.object({
        projectId: z.string().describe('The project id, from list_projects.'),
        title: z.string().min(1).max(160),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    }, ({ projectId, title }) => run(async () => {
      await this.commands.execute(new RenameProjectCommand(projectId, { user, shareToken: null }, title));
      return text(`Renamed to “${title.trim()}”. See it in paperclip: ${linkTo(projectId)}`);
    }, projectId));

    server.registerTool('add_image', {
      title: 'Put a picture on a capsule',
      description: 'Puts a picture on a capsule: a PNG, JPEG, GIF, WebP or AVIF image the person gave you in the conversation (file), or one at an https link (fileUrl). It replaces the capsule\'s picture, if it had one. To add a new capsule for it, use change_board first (kind picture for an image by others, figure for one of the person\'s own graphs).',
      inputSchema: z.object({
        projectId: z.string().describe('The project id, from list_projects.'),
        capsuleId: z.string().describe('The capsule id, from read_board.'),
        file: FILE_PARAM.optional(),
        fileUrl: FILE_URL.optional(),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
      _meta: FILE_META,
    }, ({ projectId, capsuleId, file, fileUrl }) => run(async () => {
      const ref = fileRefOf(file, fileUrl);
      if (!ref) return failure('Give the image: file, from the conversation, or fileUrl, an https link.');
      return changed(await this.commands.execute<AddImageCommand, ChangeBoardResult>(new AddImageCommand(user, app, projectId, capsuleId, ref)), linkTo(projectId, capsuleId));
    }, projectId));

    server.registerTool('add_dataset', {
      title: 'Add a table to the library',
      description: 'Adds a table of data to the person\'s library, as a source of kind statistics holding the file: a CSV, TSV or JSON file the person gave you (file), one at an https link (fileUrl), or the table written out here (text: CSV with a header row). paperclip reads it first and answers its columns, to draw it with make_chart. Fill in what you know of where the data comes from (url, publishedIn, year, note); never invent it.',
      inputSchema: z.object({
        title: z.string().min(1).max(500).describe('What the table holds.'),
        file: FILE_PARAM.optional(),
        fileUrl: FILE_URL.optional(),
        text: z.string().max(2_000_000).optional().describe('The table itself, as CSV text with a header row, when there is no file.'),
        authors: z.array(z.string()).max(50).optional().describe('Who made the data, one per entry, like "Eurostat" or "Arendt, Hannah".'),
        year: z.number().int().optional(),
        publishedIn: z.string().optional().describe('The site, database or report the data comes from.'),
        publisher: z.string().optional(),
        url: z.string().optional().describe('Where the data is published, for a reader to check.'),
        note: z.string().max(4000).optional().describe("The person's own note on the data."),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
      _meta: FILE_META,
    }, ({ file, fileUrl, text: table, ...fields }) => run(async () => {
      const ref = fileRefOf(file, fileUrl);
      if (ref && table !== undefined) return failure('Give the table as a file, a link or text: only one.');
      if (!ref && table === undefined) return failure('Give the table: file, from the conversation, fileUrl, an https link, or text.');
      const r = await this.commands.execute<AddDatasetCommand, AddedDataset>(new AddDatasetCommand(user, fields, ref ? { file: ref } : { text: table! }));
      return text(`Added “${r.source.title}”, id ${r.source.id}: use this id with make_chart.\n${r.table}`);
    }));

    server.registerTool('read_dataset', {
      title: 'Read a table',
      description: 'Reads a table of the library (a source whose file is a CSV, TSV or JSON table): its columns with their types and ranges, and its first rows, to choose a chart. With projectId, also a table that project cites from another member\'s library.',
      inputSchema: z.object({
        sourceId: z.string().describe('The source id, from search_library or add_dataset.'),
        projectId: z.string().optional().describe('A project that cites the table, from list_projects.'),
      }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    }, ({ sourceId, projectId }) => run(async () => text(await this.queries.execute<ReadDatasetQuery, string>(new ReadDatasetQuery(user, sourceId, projectId)))));

    // Lot 26: the document's styles and page.
    server.registerTool('read_layout', {
      title: 'Read the layout',
      description: `Reads how a project's piece looks: the style of each type of text and the page, as they apply now (the preset's sheet with the project's changes), with the text types and the fonts there are.\n${LAYOUT_GUIDE}`,
      inputSchema: z.object({ projectId: z.string().describe('The project id, from list_projects.') }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    }, ({ projectId }) => run(async () => text(await this.queries.execute<ReadLayoutQuery, string>(new ReadLayoutQuery(user, projectId))), projectId));

    server.registerTool('set_layout', {
      title: 'Change the layout',
      description: `Changes how a project's piece looks, in Write mode, its print view, Word and its published page (editors and owners). Give only what changes. It shows in the board's history as made by this app, and the person can undo it.\n${LAYOUT_GUIDE}\nExample: {"styles": {"h1": {"font": "source-serif-4", "size": 20, "color": "#1f3a5f"}}, "page": {"numbers": {"place": "bottom-right"}, "contents": {"show": true}}}.`,
      inputSchema: z.object({
        projectId: z.string().describe('The project id, from list_projects.'),
        layout: z.record(z.string(), z.unknown()).describe('What changes: styles by text type, and the page.'),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    }, ({ projectId, layout }) => run(async () =>
      changed(await this.commands.execute<ChangeBoardCommand, ChangeBoardResult>(new ChangeBoardCommand(user, app, projectId, [{ op: 'updateWriting', patch: { layout } }])), linkTo(projectId)), projectId));

    server.registerTool('make_chart', {
      title: 'Draw a chart',
      description: `Draws a chart on a capsule from a table of the library: the capsule then cites the table and shows the chart, which readers can explore. Read the table first (read_dataset, or what add_dataset answered). The chart is checked against the table: a column that does not exist or does not fit is refused with the reason and the columns there are, so correct it and try again. It replaces the capsule's chart, if it had one. A capsule of kind figure suits a chart made from the person's data; add one with change_board first if needed.\n\n${CHART_FORMAT}`,
      inputSchema: z.object({
        projectId: z.string().describe('The project id, from list_projects.'),
        capsuleId: z.string().describe('The capsule id, from read_board.'),
        sourceId: z.string().describe('The table\'s source id, from search_library or add_dataset.'),
        chart: z.record(z.string(), z.unknown()).describe('The chart, in the format above.'),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    }, ({ projectId, capsuleId, sourceId, chart }) => run(async () =>
      changed(await this.commands.execute<MakeChartCommand, ChangeBoardResult>(new MakeChartCommand(user, app, projectId, capsuleId, sourceId, chart)), linkTo(projectId, capsuleId)), projectId));

    return server;
  }
}
