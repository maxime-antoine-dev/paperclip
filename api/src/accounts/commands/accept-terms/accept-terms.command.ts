/** Someone accepts the server's terms and privacy policy, in the version they were shown (lot 7). */
export class AcceptTermsCommand {
  constructor(
    readonly userId: string,
    readonly version: unknown,
  ) {}
}
