import { Inject, Injectable, type OnApplicationShutdown } from '@nestjs/common';
import type Database from 'better-sqlite3';
import { CONFIG, type Config } from '../config/config';
import { openAuthDatabase } from '../database/database';

/** Better Auth's own connection to the database file, closed with the app. */
@Injectable()
export class AuthDatabase implements OnApplicationShutdown {
  readonly db: Database.Database;

  constructor(@Inject(CONFIG) config: Config) {
    this.db = openAuthDatabase(config);
  }

  onApplicationShutdown(): void {
    if (this.db.open) this.db.close();
  }
}
