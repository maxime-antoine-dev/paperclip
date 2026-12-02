import { Injectable } from '@nestjs/common';
import type { PresencePerson, ProjectEvent } from './project-event';

type Listener = (e: ProjectEvent) => void;
type Here = { user: { id: string; name: string }; capsuleId: string | null; view: 'board' | 'write'; at: number };

/**
 * The open boards of each project, in this process. Running several API processes needs
 * a shared bus instead (STATUS.md, lot 7). Domain events reach it through
 * LiveEventsHandler; the SSE route listens to it.
 */
@Injectable()
export class LiveEventsService {
  private readonly rooms = new Map<string, Set<Listener>>();
  /** Presence (lot 5): per project, each open stream of someone signed in. */
  private readonly here = new Map<string, Map<string, Here>>();
  private clock = 0;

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

  /** Someone signed in opened the board on a new stream. */
  join(projectId: string, connection: string, user: { id: string; name: string }): void {
    let room = this.here.get(projectId);
    if (!room) this.here.set(projectId, (room = new Map<string, Here>()));
    room.set(connection, { user, capsuleId: null, view: 'board', at: ++this.clock });
    this.announce(projectId);
  }

  /** Their stream closed. */
  leave(projectId: string, connection: string): void {
    const room = this.here.get(projectId);
    if (!room?.delete(connection)) return;
    if (!room.size) this.here.delete(projectId);
    this.announce(projectId);
  }

  /** Which capsule they have open, from their stream's id. False when that stream is not theirs or is gone. */
  focus(projectId: string, connection: string, userId: string, capsuleId: string | null, view: 'board' | 'write'): boolean {
    const entry = this.here.get(projectId)?.get(connection);
    if (!entry || entry.user.id !== userId) return false;
    if (entry.capsuleId !== capsuleId || entry.view !== view) {
      Object.assign(entry, { capsuleId, view, at: ++this.clock });
      this.announce(projectId);
    }
    return true;
  }

  /** One line per person: with several tabs open, the one they used last. */
  people(projectId: string): PresencePerson[] {
    const latest = new Map<string, Here>();
    for (const h of this.here.get(projectId)?.values() ?? []) {
      const seen = latest.get(h.user.id);
      if (!seen || seen.at < h.at) latest.set(h.user.id, h);
    }
    return [...latest.values()].sort((a, b) => a.at - b.at).map((h) => ({ id: h.user.id, name: h.user.name, capsuleId: h.capsuleId, view: h.view }));
  }

  private announce(projectId: string): void {
    this.publish(projectId, { type: 'presence', people: this.people(projectId) });
  }

  listeners(projectId: string): number {
    return this.rooms.get(projectId)?.size ?? 0;
  }
}
