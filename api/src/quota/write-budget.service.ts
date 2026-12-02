import { Inject, Injectable } from '@nestjs/common';
import { ApiError } from '../common/api-error';
import { CONFIG, type Config } from '../config/config';

const HOUR_MS = 3_600_000;
/** The window is kept as one bucket a minute: sixty numbers per active account at most. */
const BUCKET_MS = 60_000;

/** Bytes written in the minute from `start`; they leave the hour an hour after the last of them. */
type Bucket = { start: number; last: number; bytes: number };

/**
 * What each account writes, against its hourly budget (lot 12, WRITE_MB_PER_HOUR): the bytes
 * of the board changes, comments, AI chat messages and source entries it sends. It bounds
 * how fast a script can fill the database between two looks at the quota. In memory, like
 * the other rate limits: one process, and a restart starts the hour again. Accounts gone
 * quiet are dropped, so the map cannot grow without end.
 */
@Injectable()
export class WriteBudget {
  private readonly spent = new Map<string, Bucket[]>();

  constructor(@Inject(CONFIG) private readonly config: Config) {}

  /**
   * Runs `work` with `bytes` counted against the account's last hour, or refuses with 429
   * `WRITE_LIMIT` and how long to wait. A write that fails, or is refused, is not counted:
   * a batch sent again after a busy database counts once.
   */
  async within<T>(userId: string, bytes: number, work: () => Promise<T>): Promise<T> {
    const giveBack = this.spend(userId, bytes);
    try {
      return await work();
    } catch (e) {
      giveBack();
      throw e;
    }
  }

  /**
   * Counts `bytes` now, or throws 429 `WRITE_LIMIT`; answers how to give them back. One
   * write larger than the whole budget passes when the hour is empty, so nothing is
   * refused for ever. A bucket leaves the hour with its last write, so the count is never
   * short, and `Retry-After` never too soon.
   */
  spend(userId: string, bytes: number, now = Date.now()): () => void {
    const max = this.config.writeBytesPerHour;
    if (max === null || bytes <= 0) return () => {};
    if (this.spent.size > 10_000) this.prune(now);
    const buckets = (this.spent.get(userId) ?? []).filter((b) => now - b.last < HOUR_MS);
    const used = buckets.reduce((sum, b) => sum + b.bytes, 0);
    if (used > 0 && used + bytes > max) {
      this.spent.set(userId, buckets);
      const wait = this.waitFor(buckets, used + bytes - max, now);
      const minutes = Math.ceil(wait / 60);
      throw new ApiError('WRITE_LIMIT', `You have written a lot in the last hour. Wait about ${minutes} minute${minutes === 1 ? '' : 's'}.`, wait);
    }
    let bucket = buckets[buckets.length - 1];
    if (bucket && now - bucket.start < BUCKET_MS) {
      bucket.bytes += bytes;
      bucket.last = now;
    } else {
      bucket = { start: now, last: now, bytes };
      buckets.push(bucket);
    }
    this.spent.set(userId, buckets);
    const counted = bucket;
    return () => {
      counted.bytes = Math.max(0, counted.bytes - bytes);
    };
  }

  /** Seconds until the oldest buckets leave the hour and free `over` bytes. */
  private waitFor(buckets: Bucket[], over: number, now: number): number {
    let freed = 0;
    for (const b of buckets) {
      freed += b.bytes;
      if (freed >= over) return Math.max(1, Math.ceil((b.last + HOUR_MS - now) / 1000));
    }
    // Larger than the whole budget: it passes once the hour is empty.
    const last = buckets[buckets.length - 1];
    return Math.max(1, Math.ceil((last.last + HOUR_MS - now) / 1000));
  }

  private prune(now: number): void {
    for (const [key, list] of this.spent) if (list.every((b) => now - b.last >= HOUR_MS)) this.spent.delete(key);
  }
}
