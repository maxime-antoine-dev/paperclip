import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { createMcpHandler, McpServer, type CallToolResult, type McpHttpHandler, type McpRequestContext } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { PRESETS } from '@paperclip/core/writing';
import { SOURCE_KINDS, type Source } from '@paperclip/core/sources';
import { OPS_GUIDE } from '../ai/prompts';
import { ApiError } from '../common/api-error';
import { CreateProjectCommand } from '../projects/commands/create-project/create-project.command';
import type { ProjectCreatedDto, ProjectListDto } from '../projects/dto/project.dto';
import { ListProjectsQuery } from '../projects/queries/list-projects/list-projects.query';
import { AddSourceCommand } from '../sources/commands/add-source/add-source.command';
import { ChangeBoardCommand } from './commands/change-board/change-board.command';
import type { ChangeBoardResult } from './commands/change-board/change-board.handler';
import type { AppUser } from './queries/get-app-user/get-app-user.handler';
import { ReadBoardQuery } from './queries/read-board/read-board.query';
import { SearchLibraryQuery } from './queries/search-library/search-library.query';

const VERSION = '1';

const INSTRUCTIONS = `paperclip is a research board for writing: each project is a piece of writing, its topics are the sections, and each capsule is one piece of material (a quote, an event, a study, a figure, an idea, a text to write) with a status. The person also keeps a library of sources that capsules cite.
Start with list_projects, then read_board. Before changing a board, tell the person what you will change. To cite a source, find it with search_library first, or add it with add_source.`;

const text = (t: string): CallToolResult => ({ content: [{ type: 'text', text: t }] });
const failure = (t: string): CallToolResult => ({ content: [{ type: 'text', text: t }], isError: true });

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

    /** Runs a tool, turning the errors a person would see into a tool error the AI can read. */
    const run = async (work: () => Promise<CallToolResult>): Promise<CallToolResult> => {
      try {
        return await work();
      } catch (e) {
        if (e instanceof ApiError) return failure(e.message);
        this.logger.error(e instanceof Error ? (e.stack ?? e.message) : String(e));
        return failure('Something went wrong on the paperclip server.');
      }
    };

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
    }, ({ projectId, capsuleIds }) => run(async () => text(await this.queries.execute<ReadBoardQuery, string>(new ReadBoardQuery(user, projectId, capsuleIds)))));

    server.registerTool('search_library', {
      title: 'Search the library',
      description: "Searches the person's source library. Every word must appear in the source (title, authors, year, journal, identifiers, tags, note). Gives each source's id, to cite it on a capsule.",
      inputSchema: z.object({ query: z.string().describe('A few words; empty lists the newest sources.') }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    }, ({ query }) => run(async () => text(await this.queries.execute<SearchLibraryQuery, string>(new SearchLibraryQuery(user.id, query)))));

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
      if (!r.applied.length) return failure(`Nothing was changed:\n${r.problems.join('\n')}`);
      const done = `Changed:\n${r.applied.map((l) => `- ${l}`).join('\n')}`;
      return text(r.problems.length ? `${done}\nNot changed:\n${r.problems.map((l) => `- ${l}`).join('\n')}` : done);
    }));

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
      return text(`Created “${r.project.title}”, id ${r.project.id}.`);
    }));

    return server;
  }
}
