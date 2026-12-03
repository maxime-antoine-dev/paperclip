import fs from 'node:fs';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { readText, TEXT_LIMITS, type ReadText } from './read-text';

/** The most memory one read may take, in megabytes: past it, the worker stops and the read fails. */
const MEMORY_MB = 1024;

/**
 * A document's text read in a worker thread (lot 33), ended after TEXT_LIMITS.seconds or
 * past MEMORY_MB, which then reads as failed. Run from the sources (the tests), where there
 * is no compiled worker, it reads in this thread, as `readText` does.
 */
export function readApart(data: Uint8Array, mime: string): Promise<ReadText> {
  const file = path.join(__dirname, 'read-text.worker.js');
  if (!fs.existsSync(file)) return readText(data, mime);
  return new Promise<ReadText>((resolve) => {
    const worker = new Worker(file, { workerData: { data, mime }, resourceLimits: { maxOldGenerationSizeMb: MEMORY_MB } });
    const done = (r: ReadText) => {
      clearTimeout(timer);
      resolve(r);
      void worker.terminate();
    };
    const timer = setTimeout(() => done({ status: 'failed', reason: `Reading it took more than ${TEXT_LIMITS.seconds} seconds.` }), TEXT_LIMITS.seconds * 1000);
    worker.once('message', (r: ReadText) => done(r));
    worker.once('error', (e: unknown) => done({ status: 'failed', reason: `It could not be read: ${e instanceof Error ? e.message : String(e)}` }));
    worker.once('exit', (code) => done({ status: 'failed', reason: code === 0 ? 'It could not be read.' : 'It took too much memory to read.' }));
  });
}
