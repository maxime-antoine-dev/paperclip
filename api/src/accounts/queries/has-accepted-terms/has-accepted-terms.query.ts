/** Whether an account accepted the server's current terms, or none are asked (lot 12, for MCP). */
export class HasAcceptedTermsQuery {
  constructor(readonly userId: string) {}
}
