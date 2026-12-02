import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';
import { OpError } from '@paperclip/core/ops';
import { SourceError } from '@paperclip/core/sources';
import { ImportError } from '@paperclip/core/exchange';
import { ApiError, type ErrorBody, type ErrorCode } from '../api-error';

/** SQLite kept a lock past its 5 s wait: worth retrying, unlike other failures. */
function databaseBusy(e: unknown): boolean {
  const driver = (e as { driverError?: unknown } | null)?.driverError ?? e;
  const code = (driver as { code?: unknown } | null)?.code;
  return typeof code === 'string' && code.startsWith('SQLITE_BUSY');
}

/** body-parser's refusals, which are plain Errors with a `type`, not HttpExceptions. */
function bodyParserError(e: unknown): string | undefined {
  return e instanceof Error ? (e as { type?: string }).type : undefined;
}

/** Turns anything thrown into `{ error, code }` with the right status. Unknown errors are logged and hidden. */
export function toErrorResponse(exception: unknown): { status: number; body: ErrorBody } {
  const out = (status: number, code: ErrorCode, error: string) => ({ status, body: { error, code } });
  if (exception instanceof ApiError) return out(exception.status, exception.code, exception.message);
  if (exception instanceof OpError) return out(400, 'INVALID_CHANGE', exception.message);
  if (exception instanceof SourceError) return out(400, 'INVALID_SOURCE', exception.message);
  if (exception instanceof ImportError) return out(400, 'INVALID_IMPORT', exception.message);
  if (databaseBusy(exception)) return out(503, 'DATABASE_BUSY', 'The server is busy. Try again in a moment.');
  // Nest wraps body-parser's errors in an HttpException; the original is its cause.
  const raw = exception instanceof HttpException && exception.cause ? exception.cause : exception;
  const parser = bodyParserError(raw);
  if (parser === 'entity.parse.failed' || raw instanceof SyntaxError) return out(400, 'INVALID_JSON', 'The request is not valid JSON.');
  if (parser === 'entity.too.large') return out(413, 'TOO_LARGE', 'The request is too large.');
  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    if (status === 404) return out(404, 'NOT_FOUND', 'Not found.');
    if (status === 413) return out(413, 'TOO_LARGE', 'The request is too large.');
    if (status < 500) return out(status, 'INVALID_REQUEST', exception.message);
  }
  return out(500, 'SERVER_ERROR', 'Something went wrong on the server.');
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('HTTP');

  catch(exception: unknown, host: ArgumentsHost): void {
    const req = host.switchToHttp().getRequest<Request>();
    const res = host.switchToHttp().getResponse<Response>();
    const { status, body } = toErrorResponse(exception);
    // The route without its query, which can hold a share token.
    const route = `${req.method} ${req.originalUrl.split('?')[0]}`;
    if (body.code === 'DATABASE_BUSY') this.logger.warn(`${route}: the database stayed locked`);
    else if (status >= 500) this.logger.error(`${route}: ${exception instanceof Error ? (exception.stack ?? exception.message) : String(exception)}`);
    if (res.headersSent) {
      res.end();
      return;
    }
    if (body.code === 'DATABASE_BUSY') res.setHeader('Retry-After', '1');
    else if (exception instanceof ApiError && exception.retryAfter) res.setHeader('Retry-After', String(Math.ceil(exception.retryAfter)));
    res.status(status).json(body);
  }
}
