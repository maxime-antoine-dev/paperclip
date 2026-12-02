import type { SessionUser } from '../../../common/session/session-user';

/** A new project from a template. (From a board file, it is exchange's ImportBoardCommand.) */
export class CreateProjectCommand {
  constructor(
    readonly user: SessionUser,
    readonly title: unknown,
    readonly template: unknown,
    readonly language?: unknown,
  ) {}
}
