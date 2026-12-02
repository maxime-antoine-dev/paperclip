/** A published piece's page, by the last part of its address ("<id>-<slug>"). Anyone may ask. */
export class GetPublishedPageQuery {
  constructor(readonly ref: string) {}
}
