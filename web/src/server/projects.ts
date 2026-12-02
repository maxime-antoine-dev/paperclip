import { useQuery } from '@tanstack/react-query';
import type { Board } from '@paperclip/core/model';
import { client, unwrap, type Schemas } from './client.ts';
import { keys, queryClient } from './query-client.ts';
import { load, save } from '../lib/storage.ts';

export type ProjectListItem = Schemas['ProjectListItemDto'];

/** The list is kept on the device, so it shows at once, and offline. */
const CACHE = 'paperclip:projects';

/** Your projects and the ones shared with you: the copy on the device, then the server's. */
export function useProjects() {
  return useQuery({
    queryKey: keys.projects,
    queryFn: async () => {
      const r = await unwrap(client.GET('/api/projects'));
      save(CACHE, r.projects);
      return r.projects;
    },
    initialData: () => load<ProjectListItem[]>(CACHE) ?? undefined,
    // The saved list is shown, then replaced by the server's straight away.
    initialDataUpdatedAt: 0,
  });
}

/** A project's board as the server has it now, for a dialog that needs its topics. */
export function useBoard(projectId: string | null) {
  return useQuery({
    queryKey: keys.board(projectId ?? ''),
    enabled: Boolean(projectId),
    queryFn: async () => (await unwrap(client.GET('/api/projects/{id}', { params: { path: { id: projectId! } } }))).board as Board,
    staleTime: 30_000,
  });
}

/** Deletes a project you own, or leaves one shared with you. */
export async function removeProject(id: string, role: ProjectListItem['role']) {
  const path = { params: { path: { id } } };
  if (role === 'owner') await unwrap(client.DELETE('/api/projects/{id}', path));
  else await unwrap(client.POST('/api/projects/{id}/leave', path));
  await queryClient.invalidateQueries({ queryKey: keys.projects });
}
