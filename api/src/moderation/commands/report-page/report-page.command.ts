import type { SessionUser } from '../../../common/session/session-user';

/** A reader reports a published page to the operator (lot 7). Anyone may, signed in or not. */
export class ReportPageCommand {
  constructor(
    readonly ip: string,
    readonly user: SessionUser | null,
    readonly body: { page?: unknown; reason?: unknown; details?: unknown; email?: unknown },
  ) {}
}
