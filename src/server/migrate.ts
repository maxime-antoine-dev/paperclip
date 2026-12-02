// npm run db:migrate: brings the database up to date. Safe to run any number of times.

import { createContext } from './context.ts';
import { migrate } from './migrations.ts';

const ctx = createContext();
const report = await migrate(ctx.db, ctx.authOptions);
const changes = [...report.auth, ...report.app];
console.log(changes.length
  ? `[migrate] ${ctx.config.dataDir}: ${changes.join('; ')}`
  : `[migrate] ${ctx.config.dataDir}: up to date, nothing changed`);
ctx.db.close();
