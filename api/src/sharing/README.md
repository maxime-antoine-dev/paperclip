# sharing

Who else can open a project: members, invitations by email, and the share link. It owns
the owner's side (the share dialog) and the recipient's side (opening an invitation or a
link). It does not own the access check itself, which is `ProjectAccessService` in
[projects](../projects/README.md), nor the `project_member` table, which projects owns and
this module writes.

## Routes

| Method | Path | Who | Dispatches |
|---|---|---|---|
| `GET` | `/api/projects/:id/sharing` | owner | `GetSharingQuery` |
| `POST` | `/api/projects/:id/invites` | owner | `CreateInviteCommand` |
| `POST` | `/api/projects/:id/invites/:inviteId/resend` | owner | `ResendInviteCommand` |
| `DELETE` | `/api/projects/:id/invites/:inviteId` | owner | `RevokeInviteCommand` |
| `PATCH` | `/api/projects/:id/members/:userId` | owner | `SetMemberRoleCommand` |
| `DELETE` | `/api/projects/:id/members/:userId` | owner | `RemoveMemberCommand` |
| `PUT` | `/api/projects/:id/link` | owner | `SetLinkCommand` |
| `POST` | `/api/projects/:id/transfer` | owner | `TransferOwnershipCommand` |
| `GET` | `/api/invites/:token` | anyone | `GetInviteQuery` |
| `POST` | `/api/invites/:token/accept` | signed in | `AcceptInviteCommand` |
| `GET` | `/api/share/:token` | anyone | `GetShareLinkQuery` |
| `POST` | `/api/share/:token/join` | signed in | `JoinViaLinkCommand` |

Every owner route answers the whole sharing state (members, pending invitations, link),
so the dialog replaces what it shows.

## Commands

- `CreateInviteCommand`: emails an invitation, as editor (the default) or viewer.
  `ResendInviteCommand` sends a fresh one that replaces the pending one, and
  `RevokeInviteCommand` cancels it.
- `SetMemberRoleCommand` and `RemoveMemberCommand`: change a member's role, or remove them.
- `SetLinkCommand`: turns the link on with a role, changes its role, or turns it off with `null`.
- `AcceptInviteCommand` and `JoinViaLinkCommand`: the recipient becomes a member, by
  invitation or through the link.
- `TransferOwnershipCommand` (lot 5): `{ userId }`, a member, becomes the owner, and the
  owner becomes an editor. Both roles become direct (`via_link_id` cleared). The update of
  `project.owner_id` is guarded on the owner who asked, so two transfers at once cannot
  both win. Publishes `OwnershipTransferredEvent` (publishing moves the published piece)
  and `ProjectAccessChangedEvent`.

## Queries

- `GetSharingQuery`: members, pending invitations and the link, for the owner.
- `GetInviteQuery`: what an invitation is for (address, role, status, project, who sent
  it), before anyone signs in.
- `GetShareLinkQuery`: what a link opens, its role, and the visitor's own role if they are
  already a member.
- `HasPendingInviteQuery`: whether an address has a live invitation. It has no route:
  invite-only sign-up asks it ([auth](../auth/README.md)).

## Events

- `ProjectAccessChangedEvent`, published by accept, join, set role, remove member, set
  link and transfer.
- `OwnershipTransferredEvent` (lot 5), published by transfer, with the old and the new
  owner. [publishing](../publishing/README.md) moves the publication to the new owner. [live-events](../live-events/README.md) sends `access`. Creating, resending and
  cancelling an invitation change nobody's access, and publish nothing.

## Tables

| Entity | Table | Notes |
|---|---|---|
| `ShareLinkEntity` | `share_link` | `token` unique; `role` is `editor` or `viewer`. Cascades from `project`. `revoked_at` exists but is never set: turning the link off deletes the row. |
| `ProjectInviteEntity` | `project_invite` | `token_hash` unique: only the SHA-256 of the token is stored, and the token itself is in the email. `role` is `editor` or `viewer`. Cascades from `project`. |

## Rules

- **Only the owner manages sharing**, and can give only `editor` or `viewer` (`sharedRole`
  in [`sharing.service.ts`](sharing.service.ts)). The owner's own row can be neither
  changed nor removed: the owner hands the project on with a transfer instead.
- **A project goes only to a member** (transfer, lot 5): someone who has opened it, never
  an address, so it never lands in an account of someone who did not ask for it. Its
  images count for the new owner's account from then on (they are found by
  `project.owner_id`).
- **One link per project.** Turning it on when there is one changes its role instead, and
  the members who joined through it get the new role.
  ([`commands/set-link/set-link.handler.ts`](commands/set-link/set-link.handler.ts))
- **Turning the link off deletes it.** The foreign key cascade on
  `project_member.via_link_id` removes everyone who joined through it. Turning it on again
  makes a new token.
- **A link never changes a direct member.** Joining returns the role they already have.
  ([`commands/join-via-link/join-via-link.handler.ts`](commands/join-via-link/join-via-link.handler.ts))
- **A role set by the owner is direct.** It clears `via_link_id`, so the person stays when
  the link goes.
- **An anonymous visitor on an edit link is a viewer**: editing through a link needs an
  account ([`../projects/project-access.service.ts`](../projects/project-access.service.ts)).
- **Invitations** are valid for 14 days, and the address is stored in lowercase. A new
  invitation to the same address on the same project revokes the pending one. An address
  that is already a direct member is refused with `ALREADY_MEMBER`; someone who joined
  through the link can still be invited.
- **At most 40 invitations per person in a sliding hour**, resends included, counted in
  memory (`RATE_LIMITED`). ([`invite-rate-limiter.ts`](invite-rate-limiter.ts))
- **Without email delivery**, the owner gets the invitation link back in `inviteLink`, to
  pass on. The invitation is stored before its mail is sent.
- **Accepting**
  ([`commands/accept-invite/accept-invite.handler.ts`](commands/accept-invite/accept-invite.handler.ts)):
  only the invited address, ignoring case (`WRONG_ACCOUNT` otherwise), and with `SMTP_URL`
  set, only once that address is confirmed (`EMAIL_NOT_VERIFIED`). An invitation that is
  not pending answers 410 `INVITE_CLOSED`, except to the account that already accepted it.
  Accepting never lowers a role, and makes the access direct.
- An invitation or a link of a deleted project answers 404.
