/** A picture of a published piece. Anyone may ask. */
export class GetPublishedFileQuery {
  constructor(
    readonly id: string,
    readonly version: string,
    readonly name: string,
  ) {}
}
