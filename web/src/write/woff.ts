// A WOFF font back to the TrueType (or OpenType) file it wraps (lot 26), for the Word export:
// Word embeds TrueType only, and the document fonts are served as WOFF. A WOFF file is the
// font's tables, each compressed with zlib or stored as is, behind a directory; this puts the
// tables back, four-byte aligned, behind the sfnt directory, with their original checksums.

const u32 = (v: DataView, at: number) => v.getUint32(at);
const u16 = (v: DataView, at: number) => v.getUint16(at);

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as Uint8Array<ArrayBuffer>]).stream().pipeThrough(new DecompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** The sfnt file inside a WOFF (1.0) file. Throws when it is not one. */
export async function woffToSfnt(woff: Uint8Array): Promise<Uint8Array> {
  const v = new DataView(woff.buffer, woff.byteOffset, woff.byteLength);
  if (woff.byteLength < 44 || u32(v, 0) !== 0x774f4646) throw new Error('Not a WOFF font.');
  const flavor = u32(v, 4);
  const numTables = u16(v, 12);
  const tables: { tag: number; checksum: number; data: Uint8Array }[] = [];
  for (let i = 0; i < numTables; i++) {
    const at = 44 + i * 20;
    const [tag, offset, compLength, origLength, checksum] = [u32(v, at), u32(v, at + 4), u32(v, at + 8), u32(v, at + 12), u32(v, at + 16)];
    const raw = woff.subarray(offset, offset + compLength);
    const data = compLength < origLength ? await inflate(raw) : raw;
    if (data.byteLength !== origLength) throw new Error('A table of the font does not unpack to its length.');
    tables.push({ tag, checksum, data });
  }
  tables.sort((a, b) => a.tag - b.tag);
  const pad = (n: number) => (n + 3) & ~3;
  const headerSize = 12 + numTables * 16;
  const size = tables.reduce((n, t) => n + pad(t.data.byteLength), headerSize);
  const out = new Uint8Array(size);
  const o = new DataView(out.buffer);
  const power = 2 ** Math.floor(Math.log2(numTables));
  o.setUint32(0, flavor);
  o.setUint16(4, numTables);
  o.setUint16(6, power * 16);
  o.setUint16(8, Math.log2(power));
  o.setUint16(10, numTables * 16 - power * 16);
  let at = headerSize;
  tables.forEach((t, i) => {
    const rec = 12 + i * 16;
    o.setUint32(rec, t.tag);
    o.setUint32(rec + 4, t.checksum);
    o.setUint32(rec + 8, at);
    o.setUint32(rec + 12, t.data.byteLength);
    out.set(t.data, at);
    at += pad(t.data.byteLength);
  });
  return out;
}
