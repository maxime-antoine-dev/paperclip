#!/usr/bin/env node
// The fonts a document's styles may use (lot 26), fetched from Fontsource's npm packages
// (each under the SIL Open Font License) into web/src/public/doc-fonts/<id>/, where the app,
// the published pages and the Word export find them at stable addresses:
//
//   - WOFF2, Latin and Latin Extended, regular and bold, upright and italic: for pages;
//   - WOFF, Latin, the same four faces: turned into TrueType in the browser and embedded in
//     Word files (Word embeds TrueType only).
//
// The files are committed: building paperclip needs no network. Run this again to update
// them (`node scripts/doc-fonts.mjs`), then check core/src/fonts.ts against what it prints.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const FAMILIES = [
  'newsreader', 'source-serif-4', 'eb-garamond', 'lora', 'merriweather', 'crimson-pro',
  'instrument-sans', 'inter', 'source-sans-3', 'ibm-plex-sans', 'work-sans', 'ibm-plex-mono',
];
const OUT = path.resolve(import.meta.dirname, '../web/src/public/doc-fonts');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'doc-fonts-'));

for (const id of FAMILIES) {
  const tgz = execFileSync('npm', ['pack', `@fontsource/${id}`, '--pack-destination', tmp, '--silent'], { encoding: 'utf8' }).trim().split('\n').pop();
  const dir = path.join(tmp, id);
  fs.mkdirSync(dir, { recursive: true });
  execFileSync('tar', ['xzf', path.join(tmp, tgz), '-C', dir]);
  const files = path.join(dir, 'package/files');
  const out = path.join(OUT, id);
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  const faces = [];
  for (const weight of [400, 700]) {
    for (const style of ['normal', 'italic']) {
      const wanted = [
        ...['latin', 'latin-ext'].map((subset) => `${id}-${subset}-${weight}-${style}.woff2`),
        `${id}-latin-${weight}-${style}.woff`,
      ];
      if (!fs.existsSync(path.join(files, wanted[0]))) continue;
      for (const f of wanted) if (fs.existsSync(path.join(files, f))) fs.copyFileSync(path.join(files, f), path.join(out, f));
      faces.push(`${weight} ${style}`);
    }
  }
  const license = ['LICENSE', 'LICENSE.md', 'OFL.txt'].map((f) => path.join(dir, 'package', f)).find((f) => fs.existsSync(f));
  if (license) fs.copyFileSync(license, path.join(out, 'OFL.txt'));
  const pkg = JSON.parse(fs.readFileSync(path.join(dir, 'package/package.json'), 'utf8'));
  const size = fs.readdirSync(out).reduce((n, f) => n + fs.statSync(path.join(out, f)).size, 0);
  console.log(`${id} ${pkg.version}: ${faces.join(', ')} · ${Math.round(size / 1024)} KB${license ? '' : ' · NO LICENSE FILE'}`);
}
fs.rmSync(tmp, { recursive: true, force: true });
