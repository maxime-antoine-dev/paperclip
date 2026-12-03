// npm run purge: removes for good the projects deleted more than PURGE_AFTER_DAYS (30) ago,
// with their images and published files, and forgets what undoes AI apps' changes as old (lot 30). Safe while the server runs; run it from cron.

import 'reflect-metadata';
import { CommandBus } from '@nestjs/cqrs';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { loadConfig } from './config/config';
import { PurgeDeletedProjectsCommand } from './projects/commands/purge-deleted-projects/purge-deleted-projects.command';
import type { Purged } from './projects/commands/purge-deleted-projects/purge-deleted-projects.handler';
import { ForgetAppRunsCommand } from './mcp/commands/forget-app-runs/forget-app-runs.command';

async function main(): Promise<void> {
  const config = loadConfig();
  const app = await NestFactory.createApplicationContext(AppModule.forRoot(config), { logger: ['error'] });
  try {
    const r = await app.get(CommandBus).execute<PurgeDeletedProjectsCommand, Purged>(new PurgeDeletedProjectsCommand(config.purgeAfterDays));
    console.log(`[purge] ${r.projects} project(s) deleted more than ${config.purgeAfterDays} days ago removed for good; ${r.folders} folder(s) of files without a row removed`);
    // Lot 30: what undoes AI apps' changes is kept as long as deleted projects are.
    const runs = await app.get(CommandBus).execute<ForgetAppRunsCommand, number>(new ForgetAppRunsCommand(config.purgeAfterDays));
    console.log(`[purge] ${runs} change(s) by AI apps older than ${config.purgeAfterDays} days can no longer be undone`);
  } finally {
    await app.close();
  }
}

main().catch((err: unknown) => {
  console.error(`[purge] failed: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
