/**
 * Disconnects an AI app from someone's account: its consent and every token it holds go,
 * so it can neither call /api/mcp nor refresh its way back. Connecting again asks again.
 */
export class DisconnectAppCommand {
  constructor(
    readonly userId: string,
    readonly clientId: string,
  ) {}
}
