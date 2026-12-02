/** The operator takes a published page down (lot 7). Its open reports close as removed. */
export class RemovePageCommand {
  constructor(
    readonly publicationId: string,
    readonly adminId: string,
  ) {}
}
