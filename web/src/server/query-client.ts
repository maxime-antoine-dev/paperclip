import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './client';

/**
 * Server state outside the board: projects, sharing, invitations, the library. The board
 * has its own sync engine (lib/sync.ts), which a request cache does not fit.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // The server said no: asking again will not change its mind.
      retry: (count, error) => !(error instanceof ApiError) && count < 2,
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
};
