/** Forgets the calls of AI apps older than `days` (lot 30): they can no longer be undone. Run by `npm run purge`. */
export class ForgetAppRunsCommand {
  constructor(
    readonly days: number,
    readonly now: Date = new Date(),
  ) {}
}
