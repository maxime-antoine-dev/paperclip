import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Lot 33: the text of sources' documents, and its full-text index (SQLite FTS5, accents
 * and case ignored), one row per page. Documents stored before lot 33 have no text until
 * `npm run sources:text` reads them, or an AI app asks for one.
 */
export class SourceText1796860800000 implements MigrationInterface {
  name = 'SourceText1796860800000';

  async up(q: QueryRunner): Promise<void> {
    await q.query(`
      create table source_text (
        source_id text primary key references source(id) on delete cascade,
        owner_id text not null,
        file_hash text not null,
        status text not null check (status in ('ok', 'empty', 'unsupported', 'failed')),
        reason text not null default '',
        unit text not null default 'page' check (unit in ('page', 'part', 'chapter')),
        pages text not null default '[]',
        chars integer not null default 0,
        read_at text not null
      )`);
    await q.query('create index source_text_owner on source_text(owner_id)');
    await q.query(`create virtual table source_text_index using fts5(body, source_id unindexed, owner_id unindexed, page unindexed, tokenize = 'unicode61 remove_diacritics 2')`);
    // A text that goes (its source deleted, its document removed or replaced) takes its pages out of the index.
    await q.query(`
      create trigger source_text_gone after delete on source_text
      begin delete from source_text_index where source_id = old.source_id; end`);
  }

  async down(q: QueryRunner): Promise<void> {
    await q.query('drop trigger source_text_gone');
    await q.query('drop table source_text_index');
    await q.query('drop table source_text');
  }
}
