// npm run dev: the API server (restarts on change) and Vite (hot reload), side by side.
// Open http://localhost:5173. Ctrl+C stops both.

import { spawn } from 'node:child_process';

const procs = [
  ['api', process.execPath, ['--conditions=source', '--watch-path=src/server', '--watch-path=core/src', 'src/server/index.ts'], '.'],
  ['web', process.execPath, ['../node_modules/vite/bin/vite.js'], 'web'],
].map(([name, cmd, args, cwd]) => {
  const p = spawn(cmd, args, { cwd, stdio: ['inherit', 'pipe', 'pipe'], env: process.env });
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
