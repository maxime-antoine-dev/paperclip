/** A capsule found by the search across projects (lot 6). */
export type SearchHit = {
  project: { id: string; title: string };
  capsule: { id: string; title: string; type: string; status: string; tags: string[]; date: string | null; topic: string };
  /** A few words of its text or detail, to tell hits apart. */
  snippet: string;
};

export type SearchResult = { hits: SearchHit[]; more: boolean };
