// The search across projects (lot 6): capsules matching words and #tags in every project
// you are a member of.

import { useQuery } from '@tanstack/react-query';
import { client, unwrap, type Schemas } from './client.ts';
import { keys } from './query-client.ts';

export type SearchHit = Schemas['SearchHitDto'];

export function useSearch(q: string) {
  const query = q.trim();
  return useQuery({
    queryKey: keys.search(query),
    enabled: query.length > 0,
    staleTime: 10_000,
    queryFn: async () => unwrap(client.GET('/api/search', { params: { query: { q: query } } })),
  });
}
