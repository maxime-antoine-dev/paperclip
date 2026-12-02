# mail

Sends email. It owns the transport and the one message layout. What to send, and when, is
decided by its callers: Better Auth's emails in [auth](../auth/README.md) (email
confirmation, password reset, sign-in links) and invitations in
[sharing](../sharing/README.md). It has no routes and no tables.

## Pieces

- [`mail.service.ts`](mail.service.ts): `MailService`, a global provider. With `SMTP_URL`
  set, it sends through nodemailer, from `MAIL_FROM`. Without it, `delivery` is `console`
  and each mail is printed in the terminal as `[mail] ...` lines, so a local install can
  sign in and invite people with no mail account.
- [`action-mail.ts`](action-mail.ts): `actionMail(to, subject, lines, action)`, a short
  message with one button, as text and as HTML. The HTML is plain and styled inline so it
  renders in every mail client. Every value put into it is escaped.

## Rules

- In console mode, the last 50 mails are kept in `MailService.sent`, oldest first. The
  tests read them. With `PAPERCLIP_TESTING=true`, nothing is printed.
  ([`mail.service.ts`](mail.service.ts))
- `send` is awaited by every caller, so an SMTP error reaches the request that sent the
  mail.
- The delivery mode changes behaviour elsewhere: email confirmation is required only with
  `SMTP_URL` ([auth](../auth/README.md)), and the owner gets an invitation's link back only
  in console mode ([sharing](../sharing/README.md)). `GET /api/config` reports the mode.
