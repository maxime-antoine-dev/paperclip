// npm run sources:text: reads the text of the library's documents that were not read yet
// (lot 33): those stored before lot 33, or left by a restart while waiting. Safe while the
// server runs; run it once after deploying lot 33. Documents stored since are read as they
// arrive.

import 'reflect-metadata';
import { CommandBus } from '@nestjs/cqrs';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { loadConfig } from './config/config';
import { ReadAllSourceTextsCommand } from './sources/commands/read-all-source-texts/read-all-source-texts.command';
import type { ReadAllResult } from './sources/commands/read-all-source-texts/read-all-source-texts.handler';

async function main(): Promise<void> {
  const config = loadConfig();
  const app = await NestFactory.createApplicationContext(AppModule.forRoot(config), { logger: ['error', 'warn'] });
  try {
    const r = await app.get(CommandBus).execute<ReadAllSourceTextsCommand, ReadAllResult>(new ReadAllSourceTextsCommand());
    console.log(`[sources:text] ${r.read} document(s) read, ${r.withText} with text`);
  } finally {
    await app.close();
  }
}

main().catch((err: unknown) => {
  console.error(`[sources:text] failed: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
