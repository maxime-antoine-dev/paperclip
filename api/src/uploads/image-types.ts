/** The images a capsule can hold. SVG is refused: it can carry scripts. */
export const IMAGE_TYPES: Record<string, string> = {
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/avif': 'avif',
};

/**
 * The type of an image from its first bytes, or null when it is none of IMAGE_TYPES. For a
 * file fetched from a link (lot 25), whose sender's word on its type is not taken.
 */
export function sniffImage(data: Uint8Array): string | null {
  const at = (offset: number, ...bytes: number[]) => bytes.every((b, i) => data[offset + i] === b);
  const ascii = (offset: number, text: string) => at(offset, ...[...text].map((c) => c.charCodeAt(0)));
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png';
  if (at(0, 0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (ascii(0, 'GIF87a') || ascii(0, 'GIF89a')) return 'image/gif';
  if (ascii(0, 'RIFF') && ascii(8, 'WEBP')) return 'image/webp';
  if (ascii(4, 'ftyp')) {
    // The major brand at 8, then the compatible ones from 16 to the end of the ftyp box.
    const end = Math.min(data.length, ((data[0] << 24) | (data[1] << 16) | (data[2] << 8) | data[3]) >>> 0);
    for (let at8 = 8; at8 + 4 <= end; at8 += at8 === 8 ? 8 : 4) {
      if (ascii(at8, 'avif') || ascii(at8, 'avis')) return 'image/avif';
    }
  }
  return null;
}
