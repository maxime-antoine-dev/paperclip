/**
 * Who has the board open, and which capsule each has open (lot 5). Lot 30: an AI app that
 * worked on the project in the last two minutes too, with `app` set (its id is `app:<client>`).
 */
export type PresencePerson = { id: string; name: string; capsuleId: string | null; view: 'board' | 'write'; app?: true };

/** What an open board hears about its project, over Server-Sent Events. */
export type ProjectEvent =
  | { type: 'version'; version: number }
  | { type: 'meta' }
  | { type: 'access' }
  /** A source the project cites was edited or deleted by its owner (lot 2). */
  | { type: 'sources' }
  | { type: 'deleted' }
  /** A comment was added, edited, resolved or deleted (lot 5). */
  | { type: 'comments' }
  /** First on every stream: the id this connection reports its open capsule with (lot 5). */
  | { type: 'hello'; connection: string }
  /** Everyone signed in with the board open, on every change (lot 5). */
  | { type: 'presence'; people: PresencePerson[] };
