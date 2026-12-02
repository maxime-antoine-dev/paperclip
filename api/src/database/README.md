# database

The SQLite file and how paperclip talks to it: the connection options, the list of
entities and migrations, the migrator, and the transaction serializer. It owns no domain
table (each entity lives in its module) and no routes.

## Pieces

- [`database.ts`](database.ts): TypeORM's options, and Better Auth's own connection. Both
  open the same file in WAL mode, with foreign keys on and a 5 second busy timeout.
  `synchronize` and `migrationsRun` are off.
- [`entities.ts`](entities.ts): every entity and migration, listed by hand. A glob would
  make TypeORM load `.ts` files itself, which works neither in the build nor in the tests.
- [`migrate-database.ts`](migrate-database.ts): `migrateDatabase` runs Better Auth's
  migrations, then TypeORM's, each TypeORM migration in its own transaction.
  `pendingMigrations` lists what a database still lacks, without changing it.
- [`legacy-migrations.ts`](legacy-migrations.ts): the numbered SQL migrations of lots 1 and
  2, kept verbatim. The baseline,
  [`../migrations/1796169600000-Baseline.ts`](../migrations/1796169600000-Baseline.ts),
  applies the ones a database has not run yet.
- [`transaction-serializer.ts`](transaction-serializer.ts): one transaction at a time per
  SQLite connection.
- [`../data-source.ts`](../data-source.ts): the DataSource of the TypeORM command line.

## Tables

| Table | Holds |
|---|---|
| `typeorm_migration` | The TypeORM migrations that ran. |
| `_migration` | The legacy migrations that ran: `001_projects_sharing_ops`, `002_source_library`. |

Each domain table is described in the README of the module that owns its entity.

## Rules

- **The API never migrates on boot.** [`../main.ts`](../main.ts) refuses to start, and
  says why, when `pendingMigrations` is not empty. `npm run db:migrate`
  ([`../migrate.ts`](../migrate.ts)) migrates, and a second run changes nothing.
- **A schema change is a new migration** in `api/src/migrations/`, added to `MIGRATIONS`
  in [`entities.ts`](entities.ts), with the entity changed in the same change. A shipped
  migration, legacy ones included, is never edited.
- **Entities match the schema.** Every entity matches its migrated table column for
  column: name, primary key and nullability.
  [`schema-matches-entities.guardrail.spec.ts`](schema-matches-entities.guardrail.spec.ts)
  fails otherwise. Better Auth's `user` table may have more columns than `UserEntity` reads.
- **One transaction at a time.** TypeORM's SQLite driver gives every caller the same
  connection, so two transactions that overlap share savepoints, and one can end without
  its COMMIT. The serializer patches `EntityManager.prototype` so that `transaction`,
  `save`, `remove`, `softRemove` and `recover` wait their turn. A call made inside a turn
  goes straight through, as a savepoint. A turn that waited more than 10 seconds is
  logged. ([`transaction-serializer.ts`](transaction-serializer.ts))
- **No other way in.** No query runner started by hand, no raw `BEGIN`, no query builder
  with its own transaction.
  [`transactions-serialized.guardrail.spec.ts`](transactions-serialized.guardrail.spec.ts)
  fails on those, and checks that `app.module.ts` and `data-source.ts` install the
  serializer.
- **A transaction awaits the database and nothing else.** Only one runs at a time, so a
  file write or a mail inside one would hold up every other write. Files are written
  before or after it (see [sources](../sources/README.md) and
  [uploads](../uploads/README.md)).
- **Foreign keys carry the deletes.** Deleting an account cascades to its projects and its
  sources, and through them to members, links, invitations, the op log, uploads and
  `project_source`.
- Better Auth writes through its own connection, which the serializer does not cover. The
  busy timeout is what makes the two connections wait for each other. When it runs out,
  the request answers 503 `DATABASE_BUSY` (lot 7, [common](../common/README.md)) and the
  web app tries again.
- **Backups copy the file while the API runs**, with SQLite's online backup, never with
  `cp` (which could catch a half-written page). `npm run backup`
  ([`../operations/backup.ts`](../operations/backup.ts), lot 7) does it; see
  [docs/deploy.md](../../../docs/deploy.md).
