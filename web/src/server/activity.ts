// A project's activity (lot 5), computed by the server from the board's log, comments,
// members and the publication.

import { useQuery } from '@tanstack/react-query';
import { client, shareHeaders, unwrap, type Schemas } from './client.ts';
import { keys, queryClient } from './query-client.ts';

export type ActivityItem = Schemas['ActivityItemDto'];

export function useActivity(projectId: string, share: string | null, enabled: boolean) {
  return useQuery({
    queryKey: keys.activity(projectId),
    enabled,
    queryFn: async () => (await unwrap(client.GET('/api/projects/{id}/activity', { params: { path: { id: projectId } }, headers: shareHeaders(share) }))).items,
  });
}

/** The calls of AI apps undone in one request (the API's limit). */
const UNDO_AT_ONCE = 50;

/**
 * Lot 30: undoes what AI apps changed (an activity line's `undo`): what is still as they
 * left it goes back; `kept` counts what someone changed again since.
 */
export async function undoAppRuns(projectId: string, runs: string[]) {
  // A long session of an app makes one line of many calls; the route takes 50 at a time.
  // The line lists them newest first, the order they are undone in.
  const total = { undone: 0, kept: 0 };
  try {
    for (let i = 0; i < runs.length; i += UNDO_AT_ONCE) {
      const r = await unwrap(client.POST('/api/projects/{id}/app-runs/undo', { params: { path: { id: projectId } }, body: { runs: runs.slice(i, i + UNDO_AT_ONCE) } }));
      total.undone += r.undone;
      total.kept += r.kept;
    }
  } finally {
    await queryClient.invalidateQueries({ queryKey: keys.activity(projectId) });
  }
  return total;
}
