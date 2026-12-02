/**
 * The person an MCP token speaks for and the app holding it, or null when either is gone:
 * the account was deleted, or the person disconnected the app (its consent was removed).
 */
export class GetAppUserQuery {
  constructor(
    readonly userId: string,
    readonly clientId: string,
  ) {}
}
