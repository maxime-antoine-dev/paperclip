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

/**
 * Lot 30: undoes what AI apps changed (an activity line's `undo`): what is still as they
 * left it goes back; `kept` counts what someone changed again since.
 */
export async function undoAppRuns(projectId: string, runs: string[]) {
  const r = await unwrap(client.POST('/api/projects/{id}/app-runs/undo', { params: { path: { id: projectId } }, body: { runs } }));
  await queryClient.invalidateQueries({ queryKey: keys.activity(projectId) });
  return r;
}
