# /new-command

Add a write use case to the paperclip API: a command and its handler.

**Usage:** `/new-command <module> <action>`. Example: `/new-command sharing revoke-invite`.

Read the module's README first. Then create:

```
api/src/<module>/commands/<action>/
  <action>.command.ts
  <action>.handler.ts
```

**`<action>.command.ts`**: the input, as plain values (ids, the `Viewer` or `SessionUser`, DTO
fields). Never an entity.

```ts
import type { Viewer } from '../../../common/session/session-user';

export class <Action>Command {
  constructor(
    readonly projectId: string,
    readonly viewer: Viewer,
  ) {}
}
```

**`<action>.handler.ts`**: the use case.

```ts
import { CommandHandler, EventBus, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { ProjectAccessService } from '../../../projects/project-access.service';
import { <Action>Command } from './<action>.command';

@CommandHandler(<Action>Command)
export class <Action>Handler implements ICommandHandler<<Action>Command, <Result>> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly access: ProjectAccessService,
    private readonly events: EventBus,
  ) {}

  async execute(cmd: <Action>Command): Promise<<Result>> {
    const { project } = await this.access.check(cmd.projectId, cmd.viewer, 'editor');
    // Files outside the transaction. The transaction awaits the database and nothing else.
    await this.dataSource.transaction(async (m) => {
      // guarded writes: a race must be caught by the SQL (WHERE clause, unique index)
    });
    this.events.publish(new <Something>Event(project.id));
    return <result>;
  }
}
```

Then:

1. Add the handler to `providers` in `<module>.module.ts`.
2. Dispatch it from the controller with `this.commands.execute(new <Action>Command(...))`.
   The controller does nothing else. Inputs are `class-validator` DTOs in `dto/`, with
   `@ApiProperty`; the response is a DTO class too.
3. Errors a client acts on are `new ApiError('<CODE>', '<a sentence for people>')`. A new
   code goes in `ERROR_CODES` (`api/src/common/api-error.ts`) and in `docs/API.md`.
4. A side effect another module cares about (live events, files) is an event in
   `events/`, handled where it belongs. `LiveEventsHandler` maps events to what open boards
   hear.
5. Test it over HTTP in `api/test/api.test.ts` (the `setup()` harness), not by calling the
   handler.
6. `npm run openapi:export` if a route or DTO changed, update the module README, then
   `npm run check`.
