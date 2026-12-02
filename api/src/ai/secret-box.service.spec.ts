import { describe, expect, it } from 'vitest';
import type { Config } from '../config/config';
import { SecretBox } from './secret-box.service';

const box = (secret: string) => new SecretBox({ secret } as Config);

describe('SecretBox', () => {
  it('opens what it sealed, for the same row only', () => {
    const b = box('one-secret-one-secret-one-secret');
    const sealed = b.seal('sk-ant-123', 'user1/aic_1');
    expect(sealed).toMatch(/^v1\.[\w-]+\.[\w-]+\.[\w-]+$/);
    expect(sealed).not.toContain('sk-ant');
    expect(b.open(sealed, 'user1/aic_1')).toBe('sk-ant-123');
    expect(b.open(sealed, 'user2/aic_1')).toBeNull();
    expect(b.seal('sk-ant-123', 'user1/aic_1')).not.toBe(sealed);
  });

  it('opens nothing sealed under another secret, tampered with, or malformed', () => {
    const sealed = box('one-secret-one-secret-one-secret').seal('k', 'b');
    expect(box('two-secret-two-secret-two-secret').open(sealed, 'b')).toBeNull();
    const [v, iv, tag, data] = sealed.split('.');
    expect(box('one-secret-one-secret-one-secret').open([v, iv, tag, `${data}A`].join('.'), 'b')).toBeNull();
    expect(box('one-secret-one-secret-one-secret').open('v2.a.b.c', 'b')).toBeNull();
    expect(box('one-secret-one-secret-one-secret').open('', 'b')).toBeNull();
  });
});
