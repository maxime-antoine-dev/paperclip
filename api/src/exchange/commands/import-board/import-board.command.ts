import type { SessionUser } from '../../../common/session/session-user';

/**
 * A new project from a board file: a paperclip export (version 1, or version 2 with its
 * sources) or an original board.json. POST /api/projects with `import`.
 */
export class ImportBoardCommand {
  constructor(
    readonly user: SessionUser,
    readonly file: unknown,
    readonly title: unknown,
  ) {}
}
