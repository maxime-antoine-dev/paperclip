import { AsyncLocalStorage } from 'node:async_hooks';
import { Logger } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';

/**
 * One transaction at a time on the SQLite connection.
 *
 * TypeORM's better-sqlite3 driver hands every caller the same query runner on the same
 * connection, and nests a transaction started while another is open as a numbered
 * savepoint (`typeorm_1`, `typeorm_2`...). Two transactions that merely run side by side,
 * such as two requests applying changes at once, are not nested at all: they share the
 * counter, release each other's savepoints, and one ends on `no such savepoint`. TypeORM
 * then never sends the final COMMIT, so every later write lands inside a transaction that
 * never ends, and closing the process rolls them all back. Another project of the same
 * owner lost a day of writes that way before it had this guard.
 *
 * So the ways in, `transaction()` and `save`/`remove`/`softRemove`/`recover` (which open
 * one themselves when none is open), wait their turn per connection. A call made from
 * inside a turn (a nested `m.transaction`, a `save` in a transaction's body) is already in
 * it and goes straight through, as a real savepoint. Installed once, on
 * `EntityManager.prototype`, so every manager and repository of every SQLite DataSource
 * is covered; other drivers are left alone. See docs/architecture.md, "Transactions".
 */

/** The connections whose turn the current async context holds. */
const holding = new AsyncLocalStorage<ReadonlySet<DataSource>>();
const tails = new WeakMap<DataSource, Promise<unknown>>();
const inFlight = new WeakMap<DataSource, number>();
/** A turn waited this long is worth a line in the log: something holds the connection. */
export const SLOW_TURN_MS = 10_000;
const logger = new Logger('TransactionSerializer');

const SERIALIZED = ['transaction', 'save', 'remove', 'softRemove', 'recover'] as const;
const SQLITE_TYPES = new Set(['better-sqlite3', 'sqlite', 'sqljs', 'capacitor', 'expo']);
let installed = false;

function isSqlite(dataSource: DataSource): boolean {
  return SQLITE_TYPES.has(dataSource.options.type);
}

/** Whether a serialized call is running on this connection now (the watchdog reads it). */
export function transactionsInFlight(dataSource: DataSource): number {
  return inFlight.get(dataSource) ?? 0;
}

/** Runs `work` once every earlier turn on this connection has ended, holding the turn meanwhile. */
export function inTurn<T>(dataSource: DataSource, work: () => Promise<T>): Promise<T> {
  const held = holding.getStore();
  if (held?.has(dataSource)) return work();
  const queuedAt = Date.now();
  const run = async () => {
    const waited = Date.now() - queuedAt;
    if (waited > SLOW_TURN_MS) {
      logger.warn(`A database transaction waited ${Math.round(waited / 1000)} s for its turn`);
    }
    inFlight.set(dataSource, (inFlight.get(dataSource) ?? 0) + 1);
    try {
      return await holding.run(new Set([...(held ?? []), dataSource]), work);
    } finally {
      inFlight.set(dataSource, (inFlight.get(dataSource) ?? 1) - 1);
    }
  };
  const previous = tails.get(dataSource) ?? Promise.resolve();
  const result = previous.then(run, run);
  tails.set(
    dataSource,
    result.then(
      () => undefined,
      () => undefined,
    ),
  );
  return result;
}

/** Idempotent. Called where the DataSources are configured (app.module.ts, data-source.ts). */
export function installTransactionSerializer(): void {
  if (installed) return;
  installed = true;
  const proto = EntityManager.prototype as unknown as Record<
    string,
    (this: EntityManager, ...args: unknown[]) => Promise<unknown>
  >;
  for (const name of SERIALIZED) {
    const original = proto[name];
    proto[name] = function (this: EntityManager, ...args: unknown[]) {
      if (!isSqlite(this.connection)) return original.apply(this, args);
      return inTurn(this.connection, () => original.apply(this, args));
    };
  }
}
