/** Everything an account holds, as one JSON file: its projects, what is shared with it, its library. */
export class ExportAccountQuery {
  constructor(readonly userId: string) {}
}
