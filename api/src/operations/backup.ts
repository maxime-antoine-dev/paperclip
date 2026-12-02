// Backups and restores of a whole paperclip (lot 7), run by the operator from cron, never by
// the API. A backup is a folder: the database copied with SQLite's online backup (safe while
// the server runs), the files kept outside it, and the secret that signs sessions and locks
// AI keys. Files that did not change since the previous backup are hard links to it, so a
// daily backup costs the space of what changed.

import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import Database from 'better-sqlite3';
import type { Config } from '../config/config';

/** The folders of DATA_DIR that hold files: capsule images, documents, published pieces. */
export const FILE_FOLDERS = ['uploads', 'sources', 'published'] as const;
const DB_NAME = 'paperclip.db';
const MANIFEST = 'backup.json';
const PREFIX = 'paperclip-';

export type BackupReport = { dir: string; files: number; linked: number; bytes: number; removed: string[] };
type Manifest = { format: 1; createdAt: string; database: string; files: number };

/** Complete backups in the folder, oldest first: a folder with its manifest. */
export function listBackups(backupDir: string): string[] {
  if (!fs.existsSync(backupDir)) return [];
  return fs.readdirSync(backupDir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name.startsWith(PREFIX) && fs.existsSync(path.join(backupDir, d.name, MANIFEST)))
    .map((d) => d.name)
    .sort()
    .map((name) => path.join(backupDir, name));
}

/** Copies a folder, linking each file the previous backup has unchanged (same size and time). */
async function copyTree(from: string, to: string, previous: string | null, count: { files: number; linked: number; bytes: number }): Promise<void> {
  const entries = await fsp.readdir(from, { withFileTypes: true }).catch(() => null);
  if (!entries) return;
  await fsp.mkdir(to, { recursive: true });
  for (const entry of entries) {
    const src = path.join(from, entry.name);
    const dst = path.join(to, entry.name);
    const old = previous && path.join(previous, entry.name);
    if (entry.isDirectory()) {
      await copyTree(src, dst, old, count);
      continue;
    }
    if (!entry.isFile()) continue;
    const st = await fsp.stat(src).catch(() => null);
    // Gone since the listing (a document replaced, a project purged): nothing to keep.
    if (!st) continue;
    const before = old ? await fsp.stat(old).catch(() => null) : null;
    count.files += 1;
    // utimes goes through a float of seconds, so a copied time can land a hair below the
    // original's millisecond: compare within one millisecond, not to the digit.
    // A folder that takes no hard links (some network mounts) gets a copy instead.
    if (old && before && before.size === st.size && Math.abs(before.mtimeMs - st.mtimeMs) < 1 && await fsp.link(old, dst).then(() => true, () => false)) {
      count.linked += 1;
      continue;
    }
    const copied = await fsp.copyFile(src, dst).then(() => true, () => false);
    if (!copied) continue;
    await fsp.utimes(dst, st.atime, st.mtime);
    count.bytes += st.size;
  }
}

/** Makes a backup in config.backupDir, then keeps only the last config.backupKeep. */
export async function backup(config: Config, now = new Date()): Promise<BackupReport> {
  if (config.databaseFile === ':memory:') throw new Error('There is no database file to back up (DATABASE_FILE=:memory:).');
  if (!fs.existsSync(config.databaseFile)) throw new Error(`There is no database at ${config.databaseFile}.`);
  await fsp.mkdir(config.backupDir, { recursive: true });
  const name = `${PREFIX}${now.toISOString().replace(/[:.]/g, '-')}`;
  const dir = path.join(config.backupDir, name);
  const partial = `${dir}.partial`;
  const previous = listBackups(config.backupDir).at(-1) ?? null;
  await fsp.rm(partial, { recursive: true, force: true });
  await fsp.mkdir(partial, { recursive: true });
  try {
    // SQLite's online backup: a consistent copy, while the API keeps reading and writing.
    const db = new Database(config.databaseFile, { readonly: true, fileMustExist: true });
    try {
      await db.backup(path.join(partial, DB_NAME));
    } finally {
      db.close();
    }
    const count = { files: 0, linked: 0, bytes: 0 };
    for (const folder of FILE_FOLDERS) {
      await copyTree(path.join(config.dataDir, folder), path.join(partial, folder), previous && path.join(previous, folder), count);
    }
    // Without it, sessions end and saved AI keys cannot be read after a restore.
    const secret = path.join(config.dataDir, 'secret');
    if (fs.existsSync(secret)) await fsp.copyFile(secret, path.join(partial, 'secret'));
    const manifest: Manifest = { format: 1, createdAt: now.toISOString(), database: DB_NAME, files: count.files };
    await fsp.writeFile(path.join(partial, MANIFEST), `${JSON.stringify(manifest, null, 2)}\n`);
    await fsp.rename(partial, dir);
    const all = listBackups(config.backupDir);
    const removed = all.slice(0, Math.max(0, all.length - config.backupKeep));
    for (const old of removed) await fsp.rm(old, { recursive: true, force: true });
    return { dir, files: count.files, linked: count.linked, bytes: count.bytes, removed };
  } catch (e) {
    await fsp.rm(partial, { recursive: true, force: true });
    throw e;
  }
}

/**
 * Puts a backup back into DATA_DIR, with the API stopped. An existing database is not
 * overwritten unless `replace` is set; then the current data moves aside to
 * DATA_DIR/before-restore-<time>/, never deleted.
 */
export async function restore(config: Config, from: string, opts: { replace: boolean; now?: Date }): Promise<{ movedAside: string | null }> {
  const manifestFile = path.join(from, MANIFEST);
  if (!fs.existsSync(manifestFile)) throw new Error(`${from} is not a paperclip backup: it has no ${MANIFEST}.`);
  const manifest = JSON.parse(await fsp.readFile(manifestFile, 'utf8')) as Manifest;
  if (manifest.format !== 1) throw new Error(`This backup's format (${String(manifest.format)}) is not one this version reads.`);
  if (config.databaseFile === ':memory:') throw new Error('DATABASE_FILE=:memory: has nowhere to restore to.');
  const db = config.databaseFile;
  const present = [db, `${db}-wal`, `${db}-shm`, ...FILE_FOLDERS.map((f) => path.join(config.dataDir, f)), path.join(config.dataDir, 'secret')].filter((p) => fs.existsSync(p));
  let movedAside: string | null = null;
  if (fs.existsSync(db)) {
    if (!opts.replace) throw new Error(`There is a database at ${db} already. Stop the server and add --replace to move the current data aside.`);
    movedAside = path.join(config.dataDir, `before-restore-${(opts.now ?? new Date()).toISOString().replace(/[:.]/g, '-')}`);
    await fsp.mkdir(movedAside, { recursive: true });
    for (const p of present) await fsp.rename(p, path.join(movedAside, path.basename(p)));
  }
  await fsp.mkdir(path.dirname(db), { recursive: true });
  await fsp.copyFile(path.join(from, manifest.database), db);
  for (const folder of FILE_FOLDERS) await fsp.cp(path.join(from, folder), path.join(config.dataDir, folder), { recursive: true, preserveTimestamps: true }).catch((e: NodeJS.ErrnoException) => {
    if (e.code !== 'ENOENT') throw e;
  });
  if (fs.existsSync(path.join(from, 'secret'))) await fsp.copyFile(path.join(from, 'secret'), path.join(config.dataDir, 'secret'));
  return { movedAside };
}
