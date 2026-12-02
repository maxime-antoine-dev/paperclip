/** The operator lets a suspended account sign in again (lot 7). Its removed pages stay removed. */
export class LiftSuspensionCommand {
  constructor(readonly userId: string) {}
}
