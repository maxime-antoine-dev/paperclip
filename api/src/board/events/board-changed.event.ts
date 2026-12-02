/** A board moved to a new version: changes were applied (ApplyOps, an import into a project). */
export class BoardChangedEvent {
  constructor(
    readonly projectId: string,
    readonly version: number,
  ) {}
}
