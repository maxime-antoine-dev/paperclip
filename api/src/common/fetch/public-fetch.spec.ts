import { describe, expect, it } from 'vitest';
import { ApiError } from '../api-error';
import { isPublicAddress, PublicFetch } from './public-fetch';
import { sniffImage } from '../../uploads/image-types';

describe('public addresses (lot 25)', () => {
  it('refuses every address off the public internet', () => {
    for (const ip of [
      '127.0.0.1', '127.1.2.3', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.1', '169.254.169.254', '100.64.0.1',
      '0.0.0.0', '192.0.2.1', '198.18.0.1', '224.0.0.1', '255.255.255.255',
      '::', '::1', '::7f00:1', '::a9fe:a9fe', 'fe80::1', 'fd00::1', 'fc00::1', 'ff02::1', '2001:db8::1', '64:ff9b::7f00:1', '2002:7f00:1::1',
      '::ffff:127.0.0.1', '::ffff:10.0.0.1', '::ffff:169.254.169.254', 'not an address', '',
    ]) expect(isPublicAddress(ip), ip).toBe(false);
  });

  it('lets public addresses through', () => {
    for (const ip of ['1.1.1.1', '8.8.8.8', '164.132.45.132', '172.32.0.1', '100.128.0.1', '2606:4700:4700::1111', '2a01:4f8::1', '::ffff:8.8.8.8']) {
      expect(isPublicAddress(ip), ip).toBe(true);
    }
  });
});

describe('PublicFetch (lot 25)', () => {
  const fetcher = new PublicFetch();
  /** Why a link is refused; every refusal here happens before any connection. */
  const refusal = async (link: string, account = 'ann', f = fetcher) => {
    try {
      await f.get(link, 1024, account);
    } catch (e) {
      return e instanceof ApiError ? `${e.code}: ${e.message}` : `unexpected: ${String(e)}`;
    }
    return 'fetched';
  };

  it('fetches https links only', async () => {
    expect(await refusal('http://example.com/a.png')).toBe('INVALID_REQUEST: Give an https link.');
    expect(await refusal('file:///etc/passwd')).toBe('INVALID_REQUEST: Give an https link.');
    expect(await refusal('not a link')).toBe('INVALID_REQUEST: That is not a link.');
    expect(await refusal('https://ann:secret@example.com/a.png')).toMatch(/name and password/);
  });

  it('refuses an address off the public internet, written in the link or behind a name', async () => {
    for (const link of ['https://127.0.0.1/a.png', 'https://[::1]/a.png', 'https://[::7f00:1]/a.png', 'https://10.0.0.1/a.png', 'https://169.254.169.254/latest/meta-data/', 'https://[::ffff:7f00:1]/a.png', 'https://localhost/a.png']) {
      expect(await refusal(link), link).toBe('INVALID_REQUEST: That link does not lead to the public internet.');
    }
  });

  it('fetches at most 60 links an hour for one account', async () => {
    const fresh = new PublicFetch();
    for (let i = 0; i < 60; i++) expect(await refusal('http://example.com/', 'bob', fresh)).toBe('INVALID_REQUEST: Give an https link.');
    expect(await refusal('http://example.com/', 'bob', fresh)).toMatch(/^RATE_LIMITED: At most 60 files/);
    expect(await refusal('http://example.com/', 'cy', fresh)).toBe('INVALID_REQUEST: Give an https link.');
  });
});

describe('image types from their bytes (lot 25)', () => {
  const bytes = (...b: (number | string)[]) => new Uint8Array(b.flatMap((x) => (typeof x === 'string' ? [...x].map((c) => c.charCodeAt(0)) : [x])));
  it('reads PNG, JPEG, GIF, WebP and AVIF, and nothing else', () => {
    expect(sniffImage(bytes(0x89, 'PNG', 0x0d, 0x0a, 0x1a, 0x0a, 0))).toBe('image/png');
    expect(sniffImage(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('image/jpeg');
    expect(sniffImage(bytes('GIF89a'))).toBe('image/gif');
    expect(sniffImage(bytes('RIFF', 0, 0, 0, 0, 'WEBPVP8 '))).toBe('image/webp');
    expect(sniffImage(bytes(0, 0, 0, 0x1c, 'ftypavif'))).toBe('image/avif');
    // The AVIF brand among the compatible ones, after mif1.
    expect(sniffImage(bytes(0, 0, 0, 0x1c, 'ftypmif1', 0, 0, 0, 0, 'mif1avifmiaf'))).toBe('image/avif');
    expect(sniffImage(bytes(0, 0, 0, 0x18, 'ftypmif1', 0, 0, 0, 0, 'mif1heic'))).toBeNull();
    expect(sniffImage(bytes('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull();
    expect(sniffImage(bytes('<!doctype html>'))).toBeNull();
    expect(sniffImage(bytes())).toBeNull();
  });
});
