# friends

Friends (lot 5): two accounts that agreed to be friends, after a request and an accept.
Being friends lets each see the other's library (the sources not hidden from friends) and
read the pieces the other publishes for friends. It does not open any project: a project is
still shared only by an invitation or its link ([sharing](../sharing/README.md)).

This module owns the requests, the friendships and the one question the others ask,
`FriendsService.areFriends`. What a friend can see is decided where it is served: a
friend's sources in [sources](../sources/README.md), a piece for friends in
[publishing](../publishing/README.md).

## Routes

| Method | Path | Who | Dispatches |
|---|---|---|---|
| `GET` | `/api/friends` | signed in | `ListFriendsQuery` |
| `POST` | `/api/friends/requests` | signed in | `SendFriendRequestCommand` |
| `POST` | `/api/friends/requests/:rid/accept` | the person asked | `AcceptFriendRequestCommand` |
| `DELETE` | `/api/friends/requests/:rid` | either side | `CancelFriendRequestCommand` |
| `DELETE` | `/api/friends/:userId` | signed in | `RemoveFriendCommand` |

Every route answers the whole state (`FriendsDto`), so the page replaces what it shows.

## Commands

- `SendFriendRequestCommand`: `{ email }`, any address, or `{ userId }`, someone you share
  a project with (whose address you may not know, and are not shown). If they asked you
  first, you are friends at once, and both requests go. Asking someone who is already your
  friend, or asking twice, changes nothing.
- `AcceptFriendRequestCommand`: you are friends, and any request between you goes.
- `CancelFriendRequestCommand`: cancels a request you sent, or declines one sent to you.
  Neither side is told.
- `RemoveFriendCommand`: ends the friendship for both. A friends piece of either is no
  longer readable by the other from the next request.

## Queries

- `ListFriendsQuery`: your friends (with their address and since when), the requests sent
  to you (with the sender's name and address), the ones you sent (an address, or the
  name of the co-member you asked), and suggestions: people you share a live project
  with, who are neither friends nor in a request with you, at most 50.

## Tables

| Entity | Table | Notes |
|---|---|---|
| `FriendRequestEntity` | `friend_request` | `to_email` (lowercase) or `to_user_id`, one of them. Unique per sender and address, and per sender and person. Indexed on both targets. Cascades from the sender and from `to_user_id`. |
| `FriendshipEntity` | `friendship` | Primary key `(user_a, user_b)`, the smaller id first, so a pair has one row. Indexed on `user_b`. Cascades from both accounts. |

## Rules

- **A request by address never says whether the address has an account.** The answer is
  the same either way, and the request waits under the address until someone signs in
  with it.
- **Only a confirmed address asks**: when the server sends email, an account that has not
  confirmed its address cannot send a request (`EMAIL_NOT_VERIFIED`), since the person
  asked sees that address.
- **An address is matched to an account only once it is known to be theirs**: when the
  server sends email, after they confirmed it (`emailVerified`); without email, at once,
  as everywhere else on such a server. Otherwise anyone could sign up with an address to
  see who asked for it. ([`friends.service.ts`](friends.service.ts))
- **At most 100 requests waiting per person** (`MAX_PENDING_REQUESTS`), else
  `RATE_LIMITED`: enough for real use, not for a mailing.
- **No email is sent** for a request: the person sees it on the Friends page, with a
  count in the header. Emailing a request is a follow-up in [STATUS.md](../../../STATUS.md).
- **Friendship is checked at each request**, never cached: removing a friend takes
  effect at once, wherever it is read.
- A request to `userId` needs a live project you both are members of, else `NOT_FOUND`.
  Your own address or id is `INVALID_REQUEST`.
