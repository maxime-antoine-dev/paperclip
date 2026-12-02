import { client, unwrap, type Schemas } from './client.ts';
import { keys, queryClient } from './query-client.ts';

/** Deletes a project you own, or leaves one shared with you. */
export async function removeProject(id: string, role: Schemas['ProjectHeaderDto']['role']) {
  const path = { params: { path: { id } } };
  if (role === 'owner') await unwrap(client.DELETE('/api/projects/{id}', path));
  else await unwrap(client.POST('/api/projects/{id}/leave', path));
  await queryClient.invalidateQueries({ queryKey: keys.projects });
}
