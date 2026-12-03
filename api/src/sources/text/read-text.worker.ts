// Reads one document's text in a worker thread (lot 33), so pdf.js never holds the API's
// own thread, and a read past the time limit can be stopped: the worker is terminated.
import { parentPort, workerData } from 'node:worker_threads';
import { readText } from './read-text';

const { data, mime } = workerData as { data: Uint8Array; mime: string };
void readText(data, mime).then((r) => parentPort!.postMessage(r));
