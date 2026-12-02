/** Your friends, the requests waiting on either side, and people you could ask (lot 5). */
export type FriendsState = {
  friends: { id: string; name: string; email: string; since: string }[];
  incoming: { id: string; from: { id: string; name: string; email: string }; createdAt: string }[];
  /** `to` is the address you typed, or the name of the person you asked from a project. */
  outgoing: { id: string; to: string; createdAt: string }[];
  /** People you share a project with, not friends, with no request either way. */
  suggestions: { id: string; name: string }[];
};
