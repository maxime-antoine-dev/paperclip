/** Whether an email may create an account on an invite-only server: it has a live invitation. */
export class HasPendingInviteQuery {
  constructor(readonly email: string) {}
}
