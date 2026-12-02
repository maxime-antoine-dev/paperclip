/**
 * The operator suspends an account (lot 7): its sessions end, it cannot sign in or use an
 * AI app's token, and its published pages are removed.
 */
export class SuspendAccountCommand {
  constructor(
    readonly userId: string,
    readonly reason: unknown,
    readonly adminId: string,
  ) {}
}
