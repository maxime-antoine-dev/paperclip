import type { SessionUser } from '../../../common/session/session-user';

/** A picture of a published piece. Anyone may ask; a piece for friends needs one of them (lot 5). */
export class GetPublishedFileQuery {
  constructor(
    readonly id: string,
    readonly version: string,
    readonly name: string,
    readonly user: SessionUser | null = null,
  ) {}
}
