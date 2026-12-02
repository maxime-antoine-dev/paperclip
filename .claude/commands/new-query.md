# /new-query

Add a read use case to the paperclip API: a query and its handler.

**Usage:** `/new-query <module> <action>`. Example: `/new-query sharing get-sharing`.

Read the module's README first. Then create:

```
api/src/<module>/queries/<action>/
  <action>.query.ts
  <action>.handler.ts
```

**`<action>.query.ts`**: the input, as plain values.

```ts
import type { Viewer } from '../../../common/session/session-user';

export class <Action>Query {
  constructor(
    readonly projectId: string,
    readonly viewer: Viewer,
  ) {}
}
```

**`<action>.handler.ts`**: reads only. A query never writes, never publishes an event, and
opens no transaction.

```ts
import { QueryHandler, type IQueryHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { <Action>Query } from './<action>.query';

@QueryHandler(<Action>Query)
export class <Action>Handler implements IQueryHandler<<Action>Query, <Result>> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly access: ProjectAccessService,
  ) {}

  async execute(q: <Action>Query): Promise<<Result>> {
    const { project } = await this.access.check(q.projectId, q.viewer, 'viewer');
    return <read with this.dataSource.manager>;
  }
}
```

Then:

1. Add the handler to `providers` in `<module>.module.ts`.
2. Dispatch it from the controller with `this.queries.execute(new <Action>Query(...))`, and
   describe the answer with a DTO class and `@ApiOkResponse`.
3. Without access to a project, answer 404 `PROJECT_NOT_FOUND` (what `access.check` does),
   never 403: a project you cannot see does not exist.
4. Files sent as they are go through `FileDownload` and `sendFile` (`common/file-download.ts`).
5. Test it over HTTP in `api/test/api.test.ts`, run `npm run openapi:export` if a route or
   DTO changed, update the module README, then `npm run check`.
