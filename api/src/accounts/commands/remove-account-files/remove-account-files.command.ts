/**
 * Removes the files an account keeps outside the database: the images of the projects it
 * owns and the documents of its library. Better Auth runs it just before deleting the
 * account; the rows then go with the database cascade.
 */
export class RemoveAccountFilesCommand {
  constructor(readonly userId: string) {}
}
