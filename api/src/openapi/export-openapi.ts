// Writes the API's OpenAPI contract to api/openapi.json, the file the web app generates its
// types from. With --check it writes nothing and fails when the committed file is stale.
// Boots the modules on an in-memory database, without listening.

import 'reflect-metadata';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../app.factory';
import { loadConfig } from '../config/config';
import { buildOpenApiDocument, stableJson } from './openapi';

const TARGET = path.join(__dirname, '..', '..', 'openapi.json');

async function main(): Promise<void> {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'paperclip-openapi-'));
  const config = loadConfig({ DATA_DIR: dataDir, DATABASE_FILE: ':memory:', AUTH_SECRET: 'openapi-export-openapi-export-openapi', PAPERCLIP_TESTING: 'true' });
  const app = await createApp(config, { logger: false });
  const document = stableJson(buildOpenApiDocument(app));
  await app.close();
  fs.rmSync(dataDir, { recursive: true, force: true });

  if (process.argv.includes('--check')) {
    const current = fs.existsSync(TARGET) ? fs.readFileSync(TARGET, 'utf8') : '';
    if (current !== document) {
      console.error('api/openapi.json is stale: a route or DTO changed. Run `npm run openapi:export` and commit it.');
      process.exit(1);
    }
    console.log('api/openapi.json is current');
    return;
  }
  fs.writeFileSync(TARGET, document);
  console.log(`Wrote ${TARGET}`);
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
