import dns from 'node:dns';
import https from 'node:https';
import net from 'node:net';
import { Injectable } from '@nestjs/common';
import { ApiError } from '../api-error';
import { RateLimiter } from '../http/rate-limiter';

/**
 * Fetching a file from a link the server was given (lot 25): a picture or a table an AI app
 * passes to the connector, from the person's conversation or from the web. The server is
 * public and the link comes from outside, so it must not become a way into what only the
 * server can reach: https only, to public addresses only, checked on the address actually
 * connected to (so a name that resolves to 127.0.0.1, or a redirect to one, is refused), a
 * size limit kept while reading, and a time limit. Lot 22's safe fetch for links starts here.
 */

export type FetchedFile = { data: Buffer; mime: string; name: string };

const TIME_LIMIT_MS = 20_000;
const MAX_REDIRECTS = 3;
/** Links one account may have fetched in an hour: the server's bandwidth is not a tool to spend. */
const FETCHES_PER_HOUR = 60;

/** Addresses that are not the public internet: private, loopback, link-local, shared, reserved, multicast. */
const NOT_PUBLIC = new net.BlockList();
for (const [address, prefix] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) NOT_PUBLIC.addSubnet(address, prefix, 'ipv4');
for (const [address, prefix] of [
  ['::', 96], ['::1', 128], ['64:ff9b::', 96], ['64:ff9b:1::', 48], ['100::', 64], ['2001::', 23], ['2001:db8::', 32],
  ['2002::', 16], ['fc00::', 7], ['fe80::', 10], ['fec0::', 10], ['ff00::', 8],
] as const) NOT_PUBLIC.addSubnet(address, prefix, 'ipv6');

/** Whether an IP address is on the public internet. An IPv4 address written as IPv6 is read as IPv4. */
export function isPublicAddress(ip: string): boolean {
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(ip);
  const address = mapped ? mapped[1] : ip;
  const family = net.isIP(address);
  if (family === 4) return !NOT_PUBLIC.check(address, 'ipv4');
  if (family === 6) return !/^::ffff:/i.test(address) && !NOT_PUBLIC.check(address, 'ipv6');
  return false;
}

const refused = (why: string) => new ApiError('INVALID_REQUEST', why);
const NOT_PUBLIC_MESSAGE = 'That link does not lead to the public internet.';

/** Name resolution that refuses a name with any address off the public internet. */
const publicLookup = ((hostname: string, options: dns.LookupOptions, callback: (...args: unknown[]) => void) => {
  dns.lookup(hostname, { all: true, family: options.family ?? 0 }, (err, addresses) => {
    if (err) return callback(err);
    const list = addresses;
    if (!list.length || list.some((a) => !isPublicAddress(a.address))) {
      return callback(Object.assign(new Error(NOT_PUBLIC_MESSAGE), { code: 'NOT_PUBLIC' }));
    }
    if (options.all) return callback(null, list);
    return callback(null, list[0].address, list[0].family);
  });
}) as unknown as net.LookupFunction;

/** The file's name, from the server's header or the end of the link. */
function nameOf(url: URL, disposition: string | undefined): string {
  const quoted = disposition && /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition)?.[1];
  let name = quoted || url.pathname.split('/').filter(Boolean).pop() || 'file';
  try { name = decodeURIComponent(name); } catch { /* keep it as it is */ }
  return name.slice(0, 200);
}

@Injectable()
export class PublicFetch {
  private readonly perAccount = new RateLimiter(FETCHES_PER_HOUR, 3_600_000);

  /**
   * The file at `link`, at most `maxBytes`, fetched for `account`; or ApiError
   * (`INVALID_REQUEST`, `TOO_LARGE`, `RATE_LIMITED`) saying why not.
   */
  async get(link: string, maxBytes: number, account: string): Promise<FetchedFile> {
    if (!this.perAccount.allow(account)) {
      throw new ApiError('RATE_LIMITED', `At most ${FETCHES_PER_HOUR} files can be fetched from links in an hour. Wait a while.`);
    }
    let url: URL;
    try {
      url = new URL(link);
    } catch {
      throw refused('That is not a link.');
    }
    const deadline = Date.now() + TIME_LIMIT_MS;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const r = await this.once(url, maxBytes, deadline);
      if ('data' in r) return r;
      url = r.next;
    }
    throw refused('That link redirects too many times.');
  }

  private once(url: URL, maxBytes: number, deadline: number): Promise<FetchedFile | { next: URL }> {
    if (url.protocol !== 'https:') return Promise.reject(refused('Give an https link.'));
    if (url.username || url.password) return Promise.reject(refused('A link with a name and password in it is not fetched.'));
    const host = url.hostname.replace(/^\[|\]$/g, '');
    // An address written in the link is not looked up: check it here.
    if (net.isIP(host) && !isPublicAddress(host)) return Promise.reject(refused(NOT_PUBLIC_MESSAGE));
    const limit = maxBytes >= 1048576 ? `${Math.round(maxBytes / 1048576)} MB` : `${Math.ceil(maxBytes / 1024)} KB`;
    const tooLarge = () => new ApiError('TOO_LARGE', `That file is over the ${limit} limit.`);

    return new Promise((resolve, reject) => {
      const left = deadline - Date.now();
      const late = () => refused('That link took too long to answer.');
      if (left <= 0) return reject(late());
      let timedOut = false;
      const req = https.get(url, {
        lookup: publicLookup,
        headers: { 'user-agent': 'paperclip (file fetch)', accept: '*/*', 'accept-encoding': 'identity' },
      }, (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.resume();
          try {
            return resolve({ next: new URL(res.headers.location, url) });
          } catch {
            return reject(refused('That link redirects to something that is not a link.'));
          }
        }
        if (status !== 200) {
          res.resume();
          return reject(refused(`That link answered ${status}, not the file.`));
        }
        // Asked for as it is; a server that compresses it anyway would hand over bytes no reader expects.
        const encoding = String(res.headers['content-encoding'] ?? 'identity').toLowerCase();
        if (encoding !== 'identity') {
          res.destroy();
          return reject(refused('That link sends the file compressed, which is not read here.'));
        }
        if (Number(res.headers['content-length']) > maxBytes) {
          res.destroy();
          return reject(tooLarge());
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > maxBytes) {
            res.destroy();
            reject(tooLarge());
            return;
          }
          chunks.push(chunk);
        });
        res.on('end', () => resolve({
          data: Buffer.concat(chunks),
          mime: String(res.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase(),
          name: nameOf(url, res.headers['content-disposition']),
        }));
        // Cut off mid-file, by the time limit or the other end: whichever it was, say so (once
        // settled, a second answer is ignored).
        const cut = () => reject(timedOut ? late() : refused('The file stopped arriving.'));
        res.on('error', cut);
        res.on('close', () => { if (!res.complete) cut(); });
      });
      const timer = setTimeout(() => {
        timedOut = true;
        req.destroy(Object.assign(new Error('timeout'), { code: 'TIMEOUT' }));
      }, left);
      req.on('close', () => clearTimeout(timer));
      req.on('error', (e: NodeJS.ErrnoException) => {
        reject(e.code === 'NOT_PUBLIC' ? refused(NOT_PUBLIC_MESSAGE)
          : e.code === 'TIMEOUT' || timedOut ? late()
            : e.code === 'ENOTFOUND' ? refused('That link’s site does not exist.')
              : refused('That link could not be fetched.'));
      });
    });
  }
}
