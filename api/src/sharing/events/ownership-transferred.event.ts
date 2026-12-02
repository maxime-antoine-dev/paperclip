/** A project has a new owner (lot 5): its published piece goes with it. */
export class OwnershipTransferredEvent {
  constructor(
    readonly projectId: string,
    readonly from: string,
    readonly to: string,
  ) {}
}
