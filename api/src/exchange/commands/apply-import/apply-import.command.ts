import type { SessionUser, Viewer } from '../../../common/session/session-user';

/**
 * Applies what the person kept in an import preview (a chatbot's answer or a library
 * export): sources into their library, and topics and capsules into a project or a new
 * one. One transaction: either all of it lands, or nothing does.
 */
export class ApplyImportCommand {
  constructor(
    readonly user: SessionUser,
    readonly viewer: Viewer,
    readonly body: Record<string, unknown>,
  ) {}
}
