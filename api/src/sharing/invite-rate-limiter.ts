import { Injectable } from '@nestjs/common';

const MAX_PER_HOUR = 40;

/** At most 40 invitations per person in a sliding hour. In memory, like the live events (STATUS.md). */
@Injectable()
export class InviteRateLimiter {
  private readonly hits = new Map<string, number[]>();

  allow(key: string): boolean {
    const t = Date.now();
    const list = (this.hits.get(key) ?? []).filter((x) => t - x < 3600_000);
    if (list.length >= MAX_PER_HOUR) return false;
    list.push(t);
    this.hits.set(key, list);
    return true;
  }
}
