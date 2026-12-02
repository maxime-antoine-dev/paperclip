import { describe, expect, it } from 'vitest';
import { ApiError } from '../common/api-error';
import type { Config } from '../config/config';
import { WriteBudget } from './write-budget.service';

const budget = (bytes: number | null) => new WriteBudget({ writeBytesPerHour: bytes } as Config);
const MIN = 60_000;

function refusal(f: () => void): ApiError {
  try {
    f();
  } catch (e) {
    if (e instanceof ApiError) return e;
    throw e;
  }
  throw new Error('it was not refused');
}

describe('the write budget (lot 12)', () => {
  it('counts an hour per account, and says when enough of it has gone by', () => {
    const b = budget(1000);
    b.spend('ann', 600, 0);
    b.spend('ann', 300, 10 * MIN);
    // 600 + 300 + 200 is over: the first 600 must leave the hour, at 60 min.
    const e = refusal(() => b.spend('ann', 200, 20 * MIN));
    expect(e.code).toBe('WRITE_LIMIT');
    expect(e.retryAfter).toBe(40 * 60);
    // A refused write is not counted, and someone else has their own hour.
    b.spend('ann', 100, 20 * MIN);
    b.spend('bob', 1000, 20 * MIN);
    // Once the first write is an hour old, the room is back.
    b.spend('ann', 500, 60 * MIN);
  });

  it('lets one write larger than the budget through an empty hour, and only then', () => {
    const b = budget(1000);
    b.spend('ann', 5000, 0);
    expect(refusal(() => b.spend('ann', 5000, 30 * MIN)).retryAfter).toBe(30 * 60);
    b.spend('ann', 5000, 60 * MIN);
  });

  it('does not count a write that fails', async () => {
    const b = budget(1000);
    await expect(b.within('ann', 900, () => Promise.reject(new Error('busy')))).rejects.toThrow('busy');
    await expect(b.within('ann', 900, () => Promise.resolve('saved'))).resolves.toBe('saved');
    expect(refusal(() => b.spend('ann', 200)).code).toBe('WRITE_LIMIT');
  });

  it('counts nothing with WRITE_MB_PER_HOUR=0', () => {
    const b = budget(null);
    for (let i = 0; i < 100; i += 1) b.spend('ann', 1e9, i);
  });
});
