/** What an open board hears about its project, over Server-Sent Events. */
export type ProjectEvent =
  | { type: 'version'; version: number }
  | { type: 'meta' }
  | { type: 'access' }
  /** A source the project cites was edited or deleted by its owner (lot 2). */
  | { type: 'sources' }
  | { type: 'deleted' };
