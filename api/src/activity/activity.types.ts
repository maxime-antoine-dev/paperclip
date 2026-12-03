/**
 * One line of a project's activity (lot 5). `board` groups one person's changes made close
 * together; the others are one event each. `text` is the sentence the app shows after the
 * name.
 */
export type ActivityItem = {
  kind: 'board' | 'comment' | 'joined' | 'published';
  /** When it happened (the last change of a group). */
  at: string;
  /** The first change of a group; `at` otherwise. */
  since: string;
  who: { id: string | null; name: string; ai: boolean };
  text: string;
  /** The capsules it concerns, at most three, with their title now (or when deleted). */
  capsules: { id: string; title: string }[];
  /** How many more capsules it concerns. */
  more: number;
  /**
   * Lot 30: on an AI app's line, the calls it made that can still be undone (their ids for
   * `POST /api/projects/:id/app-runs/undo`); empty otherwise.
   */
  undo: string[];
};
