// npm run dev, after building core and the API once and migrating: the TypeScript of core
// and the API rebuilt on change, the API restarted when its build changes, and Vite with
// hot reload. Open http://localhost:5173. Ctrl+C stops everything.

import { spawn } from 'node:child_process';

const tsc = 'node_modules/typescript/bin/tsc';
const procs = [
  ['core', [tsc, '-p', 'core/tsconfig.build.json', '--watch', '--preserveWatchOutput'], '.'],
  ['api:build', [tsc, '-p', 'api/tsconfig.build.json', '--watch', '--preserveWatchOutput'], '.'],
  ['api', ['--watch-path=api/dist', '--watch-path=core/dist', 'api/dist/main.js'], '.'],
  ['web', ['../node_modules/vite/bin/vite.js'], 'web'],
].map(([name, args, cwd]) => {
  // Published pages load the reader from Vite's sources (lot 9).
  const p = spawn(process.execPath, args, { cwd, stdio: ['inherit', 'pipe', 'pipe'], env: { READER_ASSETS: 'dev', ...process.env } });
  const prefix = (chunk) => chunk.toString().replace(/^(?=.)/gm, `[${name}] `);
  p.stdout.on('data', (c) => process.stdout.write(prefix(c)));
  p.stderr.on('data', (c) => process.stderr.write(prefix(c)));
  p.on('exit', (code) => {
    console.log(`[${name}] stopped (${code ?? 'signal'})`);
    shutdown(code ?? 0);
  });
  return p;
});

let stopping = false;
function shutdown(code) {
  if (stopping) return;
  stopping = true;
  for (const p of procs) if (p.exitCode === null) p.kill('SIGTERM');
  setTimeout(() => process.exit(code), 300);
}
process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
