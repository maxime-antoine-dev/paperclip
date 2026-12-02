/** Your whole library, or the sources listed, as a paperclip-library file. */
export class ExportLibraryQuery {
  constructor(
    readonly userId: string,
    readonly ids: string[],
  ) {}
}
