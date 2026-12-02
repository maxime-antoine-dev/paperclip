import { Injectable } from '@nestjs/common';
import type { ProjectEvent } from './project-event';

type Listener = (e: ProjectEvent) => void;

/**
 * The open boards of each project, in this process. Running several API processes needs
 * a shared bus instead (STATUS.md, lot 7). Domain events reach it through
 * LiveEventsHandler; the SSE route listens to it.
 */
@Injectable()
export class LiveEventsService {
  private readonly rooms = new Map<string, Set<Listener>>();

  subscribe(projectId: string, fn: Listener): () => void {
    let room = this.rooms.get(projectId);
    if (!room) this.rooms.set(projectId, (room = new Set()));
    room.add(fn);
    return () => {
      room.delete(fn);
      if (!room.size) this.rooms.delete(projectId);
    };
  }

  publish(projectId: string, e: ProjectEvent): void {
    for (const fn of this.rooms.get(projectId) ?? []) {
      try {
        fn(e);
      } catch {
        // A closed stream; it unsubscribes itself.
      }
    }
  }

  listeners(projectId: string): number {
    return this.rooms.get(projectId)?.size ?? 0;
  }
}
