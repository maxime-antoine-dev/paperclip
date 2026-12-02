// The one way the web app talks to the API: a client typed from the API's OpenAPI file
// (api/openapi.json, generated into ./schema.d.ts by `npm run openapi:export`). A route or a
// payload that does not exist does not compile.

import createClient from 'openapi-fetch';
import type { components, paths } from './schema';
import { t } from '../lib/i18n.ts';

export type Schemas = components['schemas'];

/** The server answered with an error. `message` is written for people; `code` is for code (docs/API.md). */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string | null;
  constructor(status: number, message: string, code: string | null = null) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** The server could not be reached (offline, or the server is down). */
export class NetworkError extends Error {}

export const client = createClient<paths>({ baseUrl: '', credentials: 'same-origin' });

/** What openapi-fetch resolves to: the data, or the error body, and the response. */
type Result<T> = { data?: T; error?: unknown; response: Response };

/** The data of a call, or an ApiError (the server said no) or a NetworkError (no server). */
export async function unwrap<T>(request: Promise<Result<T>>): Promise<T> {
  let r: Result<T>;
  try {
    r = await request;
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new NetworkError(t('No connection to the server.'));
  }
  if (!r.response.ok) {
    const body = (r.error ?? null) as { error?: string; code?: string } | null;
    throw new ApiError(r.response.status, body?.error || t('The server answered {status}.', { status: r.response.status }), body?.code ?? null);
  }
  return r.data as T;
}

/**
 * A multipart form as a request body. The OpenAPI types describe the form's fields, not a
 * FormData; openapi-fetch sends a FormData as is and lets the browser set the boundary.
 */
export const formBody = (form: FormData) => form as never;

/** The header that lets a share-link visitor read a project. */
export const shareHeaders = (share: string | null | undefined): Record<string, string> => (share ? { 'x-share-token': share } : {});

export const errorText = (e: unknown) => (e instanceof Error ? e.message : t('Something went wrong.'));
