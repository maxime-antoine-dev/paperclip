import { Inject, Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { ApiError } from '../common/api-error';
import { nowIso, serverId } from '../common/ids';
import type { SessionUser } from '../common/session/session-user';
import { CONFIG, type Config } from '../config/config';
import { FriendRequestEntity } from './entities/friend-request.entity';
import { FriendshipEntity } from './entities/friendship.entity';
import type { FriendsState } from './friends.types';

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;
/** Requests waiting for an answer, per person: enough for real use, not for a mailing. */
export const MAX_PENDING_REQUESTS = 100;

/** The pair as stored: the smaller id first. */
const pair = (a: string, b: string) => (a < b ? { userA: a, userB: b } : { userA: b, userB: a });

/**
 * Friends (lot 5): mutual, after a request and an accept. Other modules ask it whether two
 * people are friends (a friend's library, a page shared with friends).
 */
@Injectable()
export class FriendsService {
  constructor(
    @Inject(CONFIG) private readonly config: Config,
    private readonly dataSource: DataSource,
  ) {}

  async areFriends(a: string, b: string, m: EntityManager = this.dataSource.manager): Promise<boolean> {
    if (a === b) return false;
    return (await m.countBy(FriendshipEntity, pair(a, b))) > 0;
  }

  async friendsOf(userId: string): Promise<{ id: string; name: string }[]> {
    return this.dataSource.query(
      `select u.id, u.name from friendship f join "user" u on u.id = case when f.user_a = ? then f.user_b else f.user_a end
       where f.user_a = ? or f.user_b = ? order by u.name, u.id`,
      [userId, userId, userId],
    );
  }

  /**
   * Requests are matched to an account by address only once the address is known to be
   * theirs: with email delivery on, after they confirmed it. Otherwise anyone could sign up
   * with an address to see who asked for it.
   */
  private emailOf(user: SessionUser): string | null {
    return !this.config.smtpUrl || user.emailVerified ? user.email.toLowerCase() : null;
  }

  async state(user: SessionUser): Promise<FriendsState> {
    const me = user.id;
    const email = this.emailOf(user);
    const friends = await this.dataSource.query<{ id: string; name: string; email: string; since: string }[]>(
      `select u.id, u.name, u.email, f.created_at as since from friendship f
       join "user" u on u.id = case when f.user_a = ? then f.user_b else f.user_a end
       where f.user_a = ? or f.user_b = ? order by u.name, u.id`,
      [me, me, me],
    );
    const incoming = await this.dataSource.query<{ id: string; from_id: string; name: string; email: string; created_at: string }[]>(
      `select r.id, r.from_id, u.name, u.email, r.created_at from friend_request r join "user" u on u.id = r.from_id
       where r.from_id <> ? and (r.to_user_id = ? or (r.to_user_id is null and r.to_email = ?)) order by r.created_at desc`,
      [me, me, email ?? ''],
    );
    const outgoing = await this.dataSource.query<{ id: string; to_email: string | null; name: string | null; created_at: string }[]>(
      `select r.id, r.to_email, u.name, r.created_at from friend_request r left join "user" u on u.id = r.to_user_id
       where r.from_id = ? order by r.created_at desc`,
      [me],
    );
    const suggestions = await this.dataSource.query<{ id: string; name: string }[]>(
      `select distinct u.id, u.name from project_member mine
       join project p on p.id = mine.project_id and p.deleted_at is null
       join project_member other on other.project_id = mine.project_id and other.user_id <> mine.user_id
       join "user" u on u.id = other.user_id
       where mine.user_id = ?
         and not exists (select 1 from friendship f where (f.user_a = ? and f.user_b = u.id) or (f.user_b = ? and f.user_a = u.id))
         and not exists (select 1 from friend_request r where (r.from_id = ? and r.to_user_id = u.id) or (r.from_id = u.id and (r.to_user_id = ? or r.to_email = ?)))
       order by u.name, u.id limit 50`,
      [me, me, me, me, me, email ?? ''],
    );
    return {
      friends,
      incoming: incoming.map((r) => ({ id: r.id, from: { id: r.from_id, name: r.name, email: r.email }, createdAt: r.created_at })),
      outgoing: outgoing.map((r) => ({ id: r.id, to: r.to_email ?? r.name ?? 'Someone', createdAt: r.created_at })),
      suggestions,
    };
  }

  /**
   * Sends a request, to an address or to someone you share a project with. If they asked
   * you first, you are friends at once. The answer is the same whether an address has an
   * account or not.
   */
  async request(user: SessionUser, to: { email?: unknown; userId?: unknown }): Promise<void> {
    // The person asked sees your address: it must be yours, as for accepting an invitation.
    if (this.config.smtpUrl && !user.emailVerified) {
      throw new ApiError('EMAIL_NOT_VERIFIED', 'Confirm your email address first: open the link we sent you.');
    }
    let toEmail: string | null = null;
    let toUserId: string | null = null;
    if (typeof to.userId === 'string' && to.userId) {
      if (to.userId === user.id) throw new ApiError('INVALID_REQUEST', 'You cannot be your own friend.');
      if (!(await this.shareAProject(user.id, to.userId))) throw new ApiError('NOT_FOUND', 'No such person in your projects.');
      toUserId = to.userId;
    } else {
      const email = typeof to.email === 'string' ? to.email.trim().toLowerCase() : '';
      if (!EMAIL_RE.test(email)) throw new ApiError('INVALID_REQUEST', 'Enter a valid email address.');
      if (email === user.email.toLowerCase()) throw new ApiError('INVALID_REQUEST', 'That is your own address.');
      toEmail = email;
    }
    const myEmail = this.emailOf(user) ?? '';
    await this.dataSource.transaction(async (m) => {
      // The account behind the request, when there is one: never told to the sender.
      const target = toUserId ?? (await m.query<{ id: string }[]>('select id from "user" where lower(email) = ?', [toEmail]))[0]?.id ?? null;
      if (target && (await this.areFriends(user.id, target, m))) return;
      if (target) {
        const theirs = await m
          .createQueryBuilder(FriendRequestEntity, 'r')
          .where('r.from_id = :target and (r.to_user_id = :me or (r.to_user_id is null and r.to_email = :email))', { target, me: user.id, email: myEmail })
          .getOne();
        if (theirs) {
          await m.delete(FriendRequestEntity, { fromId: target, toUserId: user.id });
          if (myEmail) await m.delete(FriendRequestEntity, { fromId: target, toEmail: myEmail });
          await this.befriend(m, user.id, target);
          return;
        }
      }
      if ((await m.countBy(FriendRequestEntity, { fromId: user.id })) >= MAX_PENDING_REQUESTS) {
        throw new ApiError('RATE_LIMITED', `You have ${MAX_PENDING_REQUESTS} requests waiting for an answer. Cancel some first.`);
      }
      await m.createQueryBuilder().insert().into(FriendRequestEntity)
        .values({ id: serverId('fr'), fromId: user.id, toEmail, toUserId, createdAt: nowIso() })
        .orIgnore().execute();
    });
  }

  /** Accepts a request made to you: you are friends, and any request between you goes. */
  async accept(user: SessionUser, requestId: string): Promise<void> {
    const email = this.emailOf(user);
    await this.dataSource.transaction(async (m) => {
      const r = await m.findOneBy(FriendRequestEntity, { id: requestId });
      const mine = r && r.fromId !== user.id && (r.toUserId === user.id || (r.toUserId === null && email !== null && r.toEmail === email));
      if (!r || !mine) throw new ApiError('NOT_FOUND', 'This request is no longer there.');
      await m.delete(FriendRequestEntity, { id: r.id });
      // Any request of yours to them goes too, whether to their account or their address.
      await m.delete(FriendRequestEntity, { fromId: user.id, toUserId: r.fromId });
      await m.query('delete from friend_request where from_id = ? and to_email = (select lower(email) from "user" where id = ?)', [user.id, r.fromId]);
      await this.befriend(m, user.id, r.fromId);
    });
  }

  /** Cancels a request you sent, or declines one sent to you. The sender is not told. */
  async cancel(user: SessionUser, requestId: string): Promise<void> {
    const email = this.emailOf(user);
    const r = await this.dataSource.manager.findOneBy(FriendRequestEntity, { id: requestId });
    const involved = r && (r.fromId === user.id || r.toUserId === user.id || (r.toUserId === null && email !== null && r.toEmail === email));
    if (!r || !involved) throw new ApiError('NOT_FOUND', 'This request is no longer there.');
    await this.dataSource.transaction((m) => m.delete(FriendRequestEntity, { id: r.id }));
  }

  /** Ends a friendship, for both. */
  async remove(user: SessionUser, friendId: string): Promise<void> {
    await this.dataSource.transaction((m) => m.delete(FriendshipEntity, pair(user.id, friendId)));
  }

  private async befriend(m: EntityManager, a: string, b: string): Promise<void> {
    await m.createQueryBuilder().insert().into(FriendshipEntity).values({ ...pair(a, b), createdAt: nowIso() }).orIgnore().execute();
  }

  private async shareAProject(a: string, b: string): Promise<boolean> {
    const rows = await this.dataSource.query<unknown[]>(
      `select 1 from project_member x join project_member y on y.project_id = x.project_id
       join project p on p.id = x.project_id and p.deleted_at is null where x.user_id = ? and y.user_id = ? limit 1`,
      [a, b],
    );
    return rows.length > 0;
  }
}
