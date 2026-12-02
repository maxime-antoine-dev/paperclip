import type { SessionUser } from '../../../common/session/session-user';

/** Edits a source of your library. Choosing a kind settles it: lot 3's AI only revisits kinds nobody confirmed. */
export class UpdateSourceCommand {
  constructor(
    readonly user: SessionUser,
    readonly sourceId: string,
    readonly body: Record<string, unknown>,
  ) {}
}
