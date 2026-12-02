/**
 * Removes for good the projects deleted more than `days` ago (lot 7): their rows (members,
 * history, comments, published page and its reports go with the cascade), their images and
 * their published files. Run by `npm run purge` for everyone; with `ownerId`, by the API for
 * one owner who frees their space now (lot 12, `days` 0).
 */
export class PurgeDeletedProjectsCommand {
  constructor(
    readonly days: number,
    readonly now: Date = new Date(),
    readonly ownerId: string | null = null,
  ) {}
}
