import crypto from 'node:crypto';

/** Server-made ids: a prefix and 96 random bits, URL-safe. */
export const serverId = (prefix: string) => `${prefix}_${crypto.randomBytes(12).toString('base64url')}`;
/** A secret for a link or an invitation. */
export const secretToken = () => crypto.randomBytes(24).toString('base64url');
export const sha256 = (s: string | Buffer) => crypto.createHash('sha256').update(s).digest('hex');
export const nowIso = () => new Date().toISOString();
