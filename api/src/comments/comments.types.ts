/** A comment as people with access to the project see it (lot 5). */
export type CommentView = {
  id: string;
  capsuleId: string;
  author: { id: string; name: string };
  body: string;
  createdAt: string;
  editedAt: string | null;
  resolvedAt: string | null;
  resolvedBy: { id: string; name: string } | null;
  /** Lot 31: the AI app that wrote it for its author; null when they wrote it themselves. */
  via: string | null;
};

export type CommentList = { comments: CommentView[] };
