// Your account's storage against its quota, and the server's terms (lot 7).

import { useQuery } from '@tanstack/react-query';
import { client, unwrap } from './client.ts';
import { keys, queryClient } from './query-client.ts';

export function useStorage() {
  return useQuery({ queryKey: keys.storage, queryFn: () => unwrap(client.GET('/api/me/storage')) });
}

/** Removes your deleted projects for good now, freeing their space (lot 12). */
export async function purgeDeletedProjects(): Promise<number> {
  const r = await unwrap(client.POST('/api/me/storage/purge'));
  await queryClient.invalidateQueries({ queryKey: keys.storage });
  return r.projects;
}

export async function acceptTerms(version: string) {
  await unwrap(client.POST('/api/me/terms', { body: { version } }));
}
