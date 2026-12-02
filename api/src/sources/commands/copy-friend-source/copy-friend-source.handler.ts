import { CommandHandler, type ICommandHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { duplicateIndex, findDuplicate, type Source, type SourceFields } from '@paperclip/core/sources';
import { ApiError } from '../../../common/api-error';
import { FriendsService } from '../../../friends/friends.service';
import { SourceLibraryService, sourceOf } from '../../source-library.service';
import { CopyFriendSourceCommand } from './copy-friend-source.command';

@CommandHandler(CopyFriendSourceCommand)
export class CopyFriendSourceHandler implements ICommandHandler<CopyFriendSourceCommand, { source: Source; reused: boolean }> {
  constructor(
    private readonly dataSource: DataSource,
    private readonly library: SourceLibraryService,
    private readonly friends: FriendsService,
  ) {}

  async execute({ user, sourceId }: CopyFriendSourceCommand): Promise<{ source: Source; reused: boolean }> {
    const row = await this.library.get(sourceId);
    // A hidden source, or one of a stranger, does not exist as far as you can tell.
    if (!row || row.visibility !== 'friends' || !(await this.friends.areFriends(user.id, row.ownerId))) {
      throw new ApiError('NOT_FOUND', 'This source is not in a friend’s library.');
    }
    const theirs = sourceOf(row);
    const fields: SourceFields = {
      kind: theirs.kind, kindUnsure: theirs.kindUnsure, title: theirs.title, authors: theirs.authors, year: theirs.year,
      publishedIn: theirs.publishedIn, publisher: theirs.publisher, doi: theirs.doi, isbn: theirs.isbn, url: theirs.url,
      accessed: theirs.accessed, pages: theirs.pages, tags: theirs.tags, note: '', check: '', visibility: 'friends',
    };
    const dup = findDuplicate(fields, duplicateIndex(await this.library.keysOf(user.id)));
    if (dup) return { source: sourceOf((await this.library.get(dup.id))!), reused: true };
    const owner = (await this.dataSource.query<{ name: string; email: string }[]>('select name, email from "user" where id = ?', [row.ownerId]))[0];
    const from = owner?.name || owner?.email.split('@')[0] || 'a friend';
    const source = await this.library.withRoom(user.id, fields, () =>
      this.dataSource.transaction((m) => this.library.create(m, user.id, fields, null, this.library.newId(), from)));
    return { source, reused: false };
  }
}
