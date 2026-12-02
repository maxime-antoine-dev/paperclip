/** A library source was edited or deleted: the projects that cite it should reload their sources. */
export class CitedSourcesChangedEvent {
  constructor(readonly projectIds: string[]) {}
}
