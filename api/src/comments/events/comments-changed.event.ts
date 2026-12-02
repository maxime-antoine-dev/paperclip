/** A comment was added, edited, resolved or deleted: open boards fetch the comments again. */
export class CommentsChangedEvent {
  constructor(readonly projectId: string) {}
}
