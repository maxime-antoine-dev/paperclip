// Friends (lot 5): requests, friends, their libraries and the pieces they shared. Every
// change to friends answers the whole state, which replaces the cached one.

import { useQuery } from '@tanstack/react-query';
import type { FriendSource, Source } from '@paperclip/core/sources';
import { client, unwrap, type Schemas } from './client.ts';
import { keys, queryClient } from './query-client.ts';

export type FriendsState = Schemas['FriendsDto'];
export type FriendArticle = Schemas['FriendArticleDto'];

export function useFriends(enabled = true) {
  return useQuery({ queryKey: keys.friends, enabled, queryFn: () => unwrap(client.GET('/api/friends')) });
}

/** Your friends' sources, the ones they did not hide from friends. */
export function useFriendSources(enabled: boolean) {
  return useQuery({
    queryKey: keys.friendSources,
    enabled,
    queryFn: async () => (await unwrap(client.GET('/api/sources/friends'))).sources as FriendSource[],
  });
}

export function useFriendArticles() {
  return useQuery({ queryKey: keys.friendArticles, queryFn: async () => (await unwrap(client.GET('/api/publications/friends'))).articles });
}

/** A friendship that starts or ends changes whose sources and pieces you see. */
const settle = (state: FriendsState) => {
  const before = queryClient.getQueryData<FriendsState>(keys.friends)?.friends.map((f) => f.id).join() ?? '';
  queryClient.setQueryData(keys.friends, state);
  if (state.friends.map((f) => f.id).join() !== before) {
    void queryClient.invalidateQueries({ queryKey: keys.friendSources });
    void queryClient.invalidateQueries({ queryKey: keys.friendArticles });
  }
  return state;
};

export async function askFriend(to: { email: string } | { userId: string }) {
  return settle(await unwrap(client.POST('/api/friends/requests', { body: to })));
}

export async function acceptFriend(requestId: string) {
  return settle(await unwrap(client.POST('/api/friends/requests/{rid}/accept', { params: { path: { rid: requestId } } })));
}

/** Cancels a request you sent, or declines one sent to you. */
export async function dropRequest(requestId: string) {
  return settle(await unwrap(client.DELETE('/api/friends/requests/{rid}', { params: { path: { rid: requestId } } })));
}

export async function unfriend(userId: string) {
  return settle(await unwrap(client.DELETE('/api/friends/{userId}', { params: { path: { userId } } })));
}

/** Copies a friend's source into your library; `reused` when you had it already. */
export async function copyFriendSource(sourceId: string): Promise<{ source: Source; reused: boolean }> {
  const r = await unwrap(client.POST('/api/sources/{sid}/copy', { params: { path: { sid: sourceId } } }));
  await queryClient.invalidateQueries({ queryKey: keys.libraries });
  return r as { source: Source; reused: boolean };
}
