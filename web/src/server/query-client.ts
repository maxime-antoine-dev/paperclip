import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './client';

/**
 * Server state outside the board: projects, sharing, invitations, the library. The board
 * has its own sync engine (lib/sync.ts), which a request cache does not fit.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // The server said no: asking again will not change its mind, unless its database was
      // only busy (lot 7).
      retry: (count, error) => (error instanceof ApiError ? error.code === 'DATABASE_BUSY' && count < 3 : count < 2),
      // Fetch even when the browser says it is offline: a failure becomes a NetworkError,
      // which the pages turn into their own offline message.
      networkMode: 'always',
    },
    mutations: { networkMode: 'always' },
  },
});

/** Query keys, in one place so a mutation invalidates exactly what it changed. */
export const keys = {
  projects: ['projects'] as const,
  sharing: (projectId: string) => ['sharing', projectId] as const,
  invite: (token: string) => ['invite', token] as const,
  /** Your source library, per account, so one account never sees another's cached copy. */
  library: (owner: string) => ['library', owner] as const,
  /** Lot 33: where a source's text stands, and words found inside your documents. */
  sourceText: (sourceId: string) => ['source-text', sourceId] as const,
  textSearch: (owner: string, q: string) => ['text-search', owner, q] as const,
  libraries: ['library'] as const,
  /** The sources a project cites. `cited` lists their ids, so a new citation refetches. */
  projectSources: (projectId: string, cited: string) => ['project-sources', projectId, cited] as const,
  projectSourcesOf: (projectId: string) => ['project-sources', projectId] as const,
  /** A project's board, read once by a dialog that needs its topics. */
  board: (projectId: string) => ['board', projectId] as const,
  /** Your AI connections (lot 3), the models one can use, your chat in a project. */
  aiSettings: ['ai-settings'] as const,
  aiModels: (connection: string) => ['ai-models', connection] as const,
  chat: (projectId: string) => ['chat', projectId] as const,
  /** The document of a source, as bytes, for a chart (lot 8). Keyed by its version. */
  dataset: (sourceId: string, version: string) => ['dataset', sourceId, version] as const,
  /** Writing prompts (lot 4): yours, and those shared with a project. */
  prompts: (projectId: string) => ['prompts', projectId] as const,
  promptsAll: ['prompts'] as const,
  /** Whether a project's piece is published (lot 9). */
  publication: (projectId: string) => ['publication', projectId] as const,
  /** Lot 5: your friends and requests, their sources, the pieces they shared. */
  friends: ['friends'] as const,
  /** Lot 6: the search across projects. */
  search: (q: string) => ['search', q] as const,
  friendSources: ['friend-sources'] as const,
  friendArticles: ['friend-articles'] as const,
  /** Lot 5: a project's comments and its activity. */
  comments: (projectId: string) => ['comments', projectId] as const,
  activity: (projectId: string) => ['activity', projectId] as const,
  /** The AI apps connected to your account over MCP. */
  apps: ['apps'] as const,
  /** Lot 7: your storage against the quota, and the operator's lists. */
  storage: ['storage'] as const,
  admin: (...part: string[]) => ['admin', ...part] as const,
};
