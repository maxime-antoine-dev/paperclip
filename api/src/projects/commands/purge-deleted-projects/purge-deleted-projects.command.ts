/**
 * Removes for good the projects deleted more than `days` ago (lot 7): their rows (members,
 * history, comments, published page and its reports go with the cascade), their images and
 * their published files. Run by `npm run purge`, never by the API.
 */
export class PurgeDeletedProjectsCommand {
  constructor(
    readonly days: number,
    readonly now: Date = new Date(),
  ) {}
}
