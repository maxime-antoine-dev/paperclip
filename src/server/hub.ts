// Tells open pages that a project changed. In-process: running several server processes
// needs a shared bus (Redis or Postgres LISTEN/NOTIFY), noted in STATUS.md.

export type ProjectEvent =
  | { type: 'version'; version: number }
  | { type: 'meta' }
  | { type: 'access' }
  /** A source the project cites was edited or deleted by its owner (lot 2). */
  | { type: 'sources' }
  | { type: 'deleted' };

type Listener = (e: ProjectEvent) => void;

export function createHub() {
  const rooms = new Map<string, Set<Listener>>();
  return {
    subscribe(projectId: string, fn: Listener) {
      let room = rooms.get(projectId);
      if (!room) rooms.set(projectId, (room = new Set()));
      room.add(fn);
      return () => {
        room!.delete(fn);
        if (!room!.size) rooms.delete(projectId);
      };
    },
    publish(projectId: string, e: ProjectEvent) {
      for (const fn of rooms.get(projectId) ?? []) {
        try { fn(e); } catch { /* a closed stream; it unsubscribes itself */ }
      }
    },
    listeners: (projectId: string) => rooms.get(projectId)?.size ?? 0,
  };
}

export type Hub = ReturnType<typeof createHub>;
