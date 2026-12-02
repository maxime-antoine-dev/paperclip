import { Inject } from '@nestjs/common';
import { type IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { DataSource } from 'typeorm';
import { readingMinutes, type Audience, type Snapshot } from '@paperclip/core/publishing';
import { CONFIG, type Config } from '../../../config/config';
import { pageUrl } from '../../page-html';
import { ListFriendArticlesQuery } from './list-friend-articles.query';

export type FriendArticle = {
  url: string; title: string; description: string; author: { id: string; name: string }; audience: Audience;
  publishedAt: string; updatedAt: string; minutes: number;
};

/**
 * Pieces your friends published for their friends, and public ones while publishing is on.
 * Pieces for anyone with the link are left out: their author chose not to list them.
 */
@QueryHandler(ListFriendArticlesQuery)
export class ListFriendArticlesHandler implements IQueryHandler<ListFriendArticlesQuery, { articles: FriendArticle[] }> {
  constructor(
    @Inject(CONFIG) private readonly config: Config,
    private readonly dataSource: DataSource,
  ) {}

  async execute({ user }: ListFriendArticlesQuery): Promise<{ articles: FriendArticle[] }> {
    const audiences = this.config.publishing ? ['friends', 'public'] : ['friends'];
    const rows = await this.dataSource.query<
      { id: string; slug: string; title: string; audience: Audience; snapshot: string; published_at: string; updated_at: string; owner_id: string; name: string | null; email: string }[]
    >(
      `select p.id, p.slug, p.title, p.audience, p.snapshot, p.published_at, p.updated_at, p.owner_id, u.name, u.email
       from publication p join project pr on pr.id = p.project_id and pr.deleted_at is null
       join "user" u on u.id = p.owner_id
       join friendship f on (f.user_a = ? and f.user_b = p.owner_id) or (f.user_b = ? and f.user_a = p.owner_id)
       where p.snapshot is not null and p.removed_at is null and p.audience in (${audiences.map(() => '?').join(', ')})
       order by p.updated_at desc, p.id limit 100`,
      [user.id, user.id, ...audiences],
    );
    return {
      articles: rows.map((r) => {
        const snap = JSON.parse(r.snapshot) as Snapshot;
        return {
          url: pageUrl(this.config.appUrl, r.id, r.slug), title: snap.title, description: snap.description, author: { id: r.owner_id, name: r.name || r.email.split('@')[0] },
          audience: r.audience, publishedAt: r.published_at, updatedAt: r.updated_at, minutes: readingMinutes(snap.words),
        };
      }),
    };
  }
}
