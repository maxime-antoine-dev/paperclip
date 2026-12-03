import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { SourceTextService } from '../../text/source-text.service';
import { ReadAllSourceTextsCommand } from './read-all-source-texts.command';

/** How many documents were read, and how many of them gave text. */
export type ReadAllResult = { read: number; withText: number };

@CommandHandler(ReadAllSourceTextsCommand)
export class ReadAllSourceTextsHandler implements ICommandHandler<ReadAllSourceTextsCommand, ReadAllResult> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly texts: SourceTextService,
  ) {}

  async execute(): Promise<ReadAllResult> {
    // A document with no text, or a text read from the document it replaced.
    const due = await this.dataSource.query<{ id: string }[]>(
      `select s.id from source s left join source_text t on t.source_id = s.id
       where s.file_hash is not null and (t.source_id is null or t.file_hash <> s.file_hash) order by s.created_at, s.id`,
    );
    for (const { id } of due) void this.texts.schedule(id);
    await this.texts.idle();
    const ids = due.map((d) => d.id);
    let withText = 0;
    for (let i = 0; i < ids.length; i += 500) {
      const part = ids.slice(i, i + 500);
      const [r] = await this.dataSource.query<{ n: number }[]>(`select count(*) as n from source_text where status = 'ok' and source_id in (${part.map(() => '?').join(', ')})`, part);
      withText += Number(r.n);
    }
    return { read: ids.length, withText };
  }
}
