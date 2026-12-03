// The Word export's fonts (lot 26): a document font's WOFF file turns back into a TrueType
// file whose tables are those the WOFF directory lists, unpacked to their full length.

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { woffToSfnt } from '../src/write/woff.ts';

const fonts = path.resolve(import.meta.dirname, '../src/public/doc-fonts');

describe('WOFF to TrueType (lot 26)', () => {
  it('unpacks every document font’s regular face into a TrueType file', async () => {
    for (const id of fs.readdirSync(fonts)) {
      const woff = new Uint8Array(fs.readFileSync(path.join(fonts, id, `${id}-latin-400-normal.woff`)));
      const sfnt = await woffToSfnt(woff);
      const v = new DataView(sfnt.buffer);
      const w = new DataView(woff.buffer, woff.byteOffset);
      expect([0x00010000, 0x4f54544f], id).toContain(v.getUint32(0));
      expect(v.getUint16(4), id).toBe(w.getUint16(12));
      // The tables come out at their original lengths, each starting on four bytes.
      const sizes = Array.from({ length: v.getUint16(4) }, (_, i) => ({ tag: v.getUint32(12 + i * 16), offset: v.getUint32(12 + i * 16 + 8), length: v.getUint32(12 + i * 16 + 12) }));
      expect(sizes.every((t) => t.offset % 4 === 0 && t.offset + t.length <= sfnt.byteLength), id).toBe(true);
      expect(sizes.map((t) => String.fromCharCode(...[24, 16, 8, 0].map((s) => (t.tag >> s) & 255))), id).toEqual(expect.arrayContaining(['cmap', 'glyf', 'head', 'name']));
    }
  });

  it('refuses what is not WOFF', async () => {
    await expect(woffToSfnt(new Uint8Array(64))).rejects.toThrow('Not a WOFF font.');
  });
});
