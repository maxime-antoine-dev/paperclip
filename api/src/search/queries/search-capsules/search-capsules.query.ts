/** Capsules matching words or `#tags`, in every live project the person is a member of (lot 6). */
export class SearchCapsulesQuery {
  constructor(
    readonly userId: string,
    readonly q: unknown,
  ) {}
}
