import type { Response } from 'express';

/**
 * A file a query hands back for a controller to send as it is: bytes, or 304 when the
 * client's copy is current. A published page (lot 9) also answers 404 and 410 as pages.
 */
export type FileDownload = { status: 200 | 304 | 401 | 404 | 410; headers: Record<string, string>; body: Buffer | null };

export function sendFile(res: Response, file: FileDownload): void {
  res.status(file.status);
  for (const [k, v] of Object.entries(file.headers)) res.setHeader(k, v);
  if (file.body) res.end(file.body);
  else res.end();
}
