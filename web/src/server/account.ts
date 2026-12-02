// Your account's storage against its quota, and the server's terms (lot 7).

import { useQuery } from '@tanstack/react-query';
import { client, unwrap } from './client.ts';
import { keys } from './query-client.ts';

export function useStorage() {
  return useQuery({ queryKey: keys.storage, queryFn: () => unwrap(client.GET('/api/me/storage')) });
}

export async function acceptTerms(version: string) {
  await unwrap(client.POST('/api/me/terms', { body: { version } }));
}
