# /new-module

Add a domain module to the paperclip API.

**Usage:** `/new-module <name>`. Example: `/new-module datasets`.

Ask for: the module name, whether it has routes, its first commands and queries, and its
tables. Read `docs/architecture.md` and the README of the closest existing module (`sources`
is a good model). Then create:

```
api/src/<name>/
  <name>.module.ts       CqrsModule, the handlers in `providers`, the controller
  <name>.controller.ts   if it has routes: dispatches only
  commands/<action>/     one folder per write (/new-command)
  queries/<action>/      one folder per read (/new-query)
  events/                what other modules may react to
  entities/              its tables
  dto/                   inputs and answers, with @ApiProperty
  README.md              the authority for the module
```

Rules:

- Add the module to the imports of `api/src/app.module.ts`.
- **Controllers only dispatch**, through `CommandBus` and `QueryBus`. ESLint refuses a
  controller importing a service, and a guardrail test refuses an inline disable.
- Access is checked before anything runs: `SignedInGuard`, `ProjectRoleGuard(min)`, or
  `ProjectAccessService.check` in the handler.
- **Every transaction is `dataSource.transaction(...)`**, serialized for SQLite. A query
  runner started by hand, a raw `BEGIN` or a query builder opening its own transaction
  fails a guardrail test. A transaction awaits the database and nothing else: no files, no
  mail, no network.
- **A new table needs an entity and a migration in the same change.** Write the migration
  in `api/src/migrations/<timestamp>-<Name>.ts` (SQLite SQL, with `up` and `down`), list the
  entity in `ENTITIES` and the migration in `MIGRATIONS` (`api/src/database/entities.ts`),
  and add the table to `docs/architecture.md`.
  `schema-matches-entities.guardrail.spec.ts` fails until the entity and the migrated schema
  agree. A shipped migration is never edited.
- A field added by a lot says so where it is defined, and says which rows may lack it.
- Files live under `DATA_DIR/<name>/`. Deleting an account must remove them: extend
  `RemoveAccountFilesCommand` (`api/src/accounts/`).
- Routes: `npm run openapi:export`, error codes in `docs/API.md`, and tests over HTTP in
  `api/test/`. Then `npm run check`.
