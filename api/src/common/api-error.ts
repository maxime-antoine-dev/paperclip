// The one error type the API throws on purpose. Every error response is
// `{ "error": "<a sentence for people>", "code": "<a stable code for clients>" }`, and the
// codes are listed in docs/API.md. Clients branch on `code`, never on the sentence.

export const ERROR_CODES = {
  INVALID_JSON: 400,
  INVALID_REQUEST: 400,
  INVALID_CHANGE: 400,
  INVALID_SOURCE: 400,
  INVALID_IMPORT: 400,
  INVALID_PROMPT: 400,
  SIGN_IN_REQUIRED: 401,
  CROSS_SITE: 403,
  READ_ONLY: 403,
  OWNER_ONLY: 403,
  NOT_AUTHOR: 403,
  PUBLISHING_OFF: 403,
  WRONG_ACCOUNT: 403,
  PAGE_REMOVED: 403,
  ADMIN_ONLY: 403,
  EMAIL_NOT_VERIFIED: 403,
  TERMS_NOT_ACCEPTED: 403,
  NOT_FOUND: 404,
  PROJECT_NOT_FOUND: 404,
  ALREADY_MEMBER: 409,
  AI_NOT_CONNECTED: 409,
  AI_KEY_UNREADABLE: 409,
  AI_BUSY: 409,
  PROPOSAL_CLOSED: 409,
  PUBLISHING_BUSY: 409,
  INVITE_CLOSED: 410,
  TOO_LARGE: 413,
  BOARD_FULL: 413,
  QUOTA_EXCEEDED: 413,
  UNSUPPORTED_FILE: 415,
  AI_KEY_REFUSED: 422,
  RATE_LIMITED: 429,
  AI_RATE_LIMITED: 429,
  WRITE_LIMIT: 429,
  SERVER_ERROR: 500,
  AI_BAD_REQUEST: 502,
  AI_UNAVAILABLE: 502,
  DATABASE_BUSY: 503,
  NOT_READY: 503,
} as const;

export type ErrorCode = keyof typeof ERROR_CODES;

export class ApiError extends Error {
  readonly status: number;
  constructor(
    readonly code: ErrorCode,
    message: string,
    /** Seconds after which trying again can work, sent as `Retry-After` (lot 12). */
    readonly retryAfter?: number,
  ) {
    super(message);
    this.status = ERROR_CODES[code];
  }
}

/** The body of every error response. */
export type ErrorBody = { error: string; code: ErrorCode };
