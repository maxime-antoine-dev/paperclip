import { RateLimiter } from '../common/http/rate-limiter';

/**
 * How many sign-in links, resets and confirmations the server sends to one address (lot 7),
 * so it cannot be used to fill a stranger's inbox, nor to keep someone from getting their
 * own: 3 an hour for each visitor asking (by client address), 20 an hour in all. Locking an
 * address out would take seven addresses asking all hour, and still leaves a password
 * sign-in. Over the limit the email is dropped quietly: saying so would tell who has an
 * account.
 */
export class MailLimits {
  private readonly perVisitor = new RateLimiter(3, 3600_000);
  private readonly perAddress = new RateLimiter(20, 3600_000);

  allow(to: string, ip: string | null, now = Date.now()): boolean {
    const address = to.trim().toLowerCase();
    // The visitor's own share first, so one visitor over theirs does not use up the address's.
    return this.perVisitor.allow(`${ip ?? '?'} ${address}`, now) && this.perAddress.allow(address, now);
  }
}

/** The client's address from a request's headers: app.factory.ts sets X-Forwarded-For to it. */
export function clientIpOf(headers: Headers | undefined): string | null {
  return headers?.get('x-forwarded-for')?.split(',')[0]?.trim() || null;
}
