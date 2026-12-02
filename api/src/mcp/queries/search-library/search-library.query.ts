/** Someone's source library, searched by words, for an AI app that wants to cite a source. */
export class SearchLibraryQuery {
  constructor(
    readonly userId: string,
    readonly query: string,
  ) {}
}
