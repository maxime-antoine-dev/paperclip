// Publishing (lot 9): whether a project's piece is published, publishing it (the owner), and
// taking it down. The page itself is the API's (/a/<id>-<slug>), not the app's.

import { useQuery } from '@tanstack/react-query';
import { client, shareHeaders, unwrap, type Schemas } from './client.ts';
import { keys, queryClient } from './query-client.ts';

export type PublicationStatus = Schemas['PublicationStatusDto'];
export type PublishBody = Schemas['PublishDto'];

export function usePublication(projectId: string, share: string | null, enabled: boolean) {
  return useQuery({
    queryKey: keys.publication(projectId),
    enabled,
    queryFn: () => unwrap(client.GET('/api/projects/{id}/publication', { params: { path: { id: projectId } }, headers: shareHeaders(share) })),
  });
}

const settle = (projectId: string, status: PublicationStatus) => {
  queryClient.setQueryData(keys.publication(projectId), status);
  return status;
};

export async function publish(projectId: string, body: PublishBody): Promise<PublicationStatus> {
  return settle(projectId, await unwrap(client.PUT('/api/projects/{id}/publication', { params: { path: { id: projectId } }, body })));
}

export async function unpublish(projectId: string): Promise<PublicationStatus> {
  return settle(projectId, await unwrap(client.DELETE('/api/projects/{id}/publication', { params: { path: { id: projectId } } })));
}
