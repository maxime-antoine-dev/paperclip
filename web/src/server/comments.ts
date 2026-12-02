// Comments on capsules (lot 5). Every change answers the project's whole list; open boards
// hear about the others' changes over the live events and fetch it again.

import { useQuery } from '@tanstack/react-query';
import { client, shareHeaders, unwrap, type Schemas } from './client.ts';
import { keys, queryClient } from './query-client.ts';

export type Comment = Schemas['CommentDto'];

export function useComments(projectId: string, share: string | null) {
  return useQuery({
    queryKey: keys.comments(projectId),
    queryFn: async () => (await unwrap(client.GET('/api/projects/{id}/comments', { params: { path: { id: projectId } }, headers: shareHeaders(share) }))).comments,
  });
}

/** Open comments per capsule, for the counts on cards and blocks. */
export function openCounts(comments: Comment[] | undefined): Map<string, number> {
  const counts = new Map<string, number>();
  for (const c of comments ?? []) if (!c.resolvedAt) counts.set(c.capsuleId, (counts.get(c.capsuleId) ?? 0) + 1);
  return counts;
}

const settle = (projectId: string, r: { comments: Comment[] }) => {
  queryClient.setQueryData(keys.comments(projectId), r.comments);
  return r.comments;
};
const at = (projectId: string, cid: string) => ({ params: { path: { id: projectId, cid } } });

export async function addComment(projectId: string, capsuleId: string, body: string) {
  return settle(projectId, await unwrap(client.POST('/api/projects/{id}/comments', { params: { path: { id: projectId } }, body: { capsuleId, body } })));
}

export async function editComment(projectId: string, cid: string, body: string) {
  return settle(projectId, await unwrap(client.PATCH('/api/projects/{id}/comments/{cid}', { ...at(projectId, cid), body: { body } })));
}

export async function resolveComment(projectId: string, cid: string, resolved: boolean) {
  return settle(projectId, await unwrap(client.PUT('/api/projects/{id}/comments/{cid}/resolved', { ...at(projectId, cid), body: { resolved } })));
}

export async function deleteComment(projectId: string, cid: string) {
  return settle(projectId, await unwrap(client.DELETE('/api/projects/{id}/comments/{cid}', at(projectId, cid))));
}
