// The DataSource of the TypeORM command line (`npx typeorm migration:show -d dist/data-source.js`),
// for writing the migrations of later lots. The app builds its own in app.module.ts.

import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { loadConfig } from './config/config';
import { dataSourceOptions } from './database/database';
import { installTransactionSerializer } from './database/transaction-serializer';

installTransactionSerializer();

export default new DataSource(dataSourceOptions(loadConfig()));
