# Running a public paperclip

How to run paperclip for people you do not know: on the internet, open to sign-ups, with
published pages anyone can read. A server for yourself or a few friends needs only the
first two sections. Everything here uses Docker Compose; the README covers running without
Docker.

What lot 7 verified and what it did not is in [STATUS.md](../STATUS.md). In particular,
the steps below were not run on a real server behind a real HTTPS proxy: the commands are
the ones the tests and a local Docker run used.

## 1. What you need

- A machine with Docker and a disk you can grow. paperclip is one API process and one
  SQLite file: a small virtual server (1 CPU, 1 to 2 GB of memory) is plenty for hundreds
  of people. Storage is what grows: each account may store `QUOTA_MB` (1000 MB by default).
- A domain name pointing at it, and a reverse proxy that serves HTTPS (Caddy is the
  simplest: it gets the certificate by itself).
- An email account that sends over SMTP. Without one, sign-in links and invitations are
  printed in the API's log, which is fine for you alone and useless for anyone else.
- A second place to keep backups: another machine, or object storage.

## 2. Settings

Copy `.env.example` to `.env` next to `docker-compose.yml`. For a public server:

```sh
APP_URL=https://paperclip.example.org
AUTH_SECRET=...                      # openssl rand -base64 32; never change it afterwards
SMTP_URL=smtps://user:password@smtp.example.org:465
MAIL_FROM="paperclip <no-reply@example.org>"

OPERATOR_NAME="Your name or your association"
OPERATOR_EMAIL=you@example.org       # shown in the terms, and where people write to you
ADMIN_EMAILS=you@example.org         # sees the admin page, gets reports by email

QUOTA_MB=1000                        # per account; 0 for none
WRITE_MB_PER_HOUR=20                 # what one account may write in an hour; 0 for none
MAX_USERS=500                        # stop sign-ups there; invited people still get in
REAL_IP_FROM=172.16.0.0/12           # see section 3
LOG_FORMAT=json                      # if a log collector reads the logs
```

- `AUTH_SECRET` signs sessions and locks the AI keys people save. Changing it signs
  everyone out and makes every saved key unreadable. Keep it with your backups (a backup
  holds it only when it was generated into `DATA_DIR/secret`).
- `SMTP_URL` also makes new password accounts confirm their address, so nobody can claim
  someone else's email. An `ADMIN_EMAILS` address counts only once it is confirmed: by the
  confirmation email, or, without SMTP, by signing in once with a sign-in link, which
  only the API's log shows (`docker compose logs api`).
- `SIGNUP=invite-only` keeps the server to the people its members invite (and
  `ALLOWED_EMAILS`). With `SIGNUP=open` and `MAX_USERS`, anyone may join until it is full.
- Publishing is on by default. `PUBLISHING=off` keeps every piece for friends only.

Then:

```sh
docker compose up -d --build
docker compose logs -f api           # "API on http://0.0.0.0:8787 · app URL ..." once it is up
```

The API container runs the database migrations each time it starts, before the API, so an
upgrade migrates by itself (section 7).

## 3. HTTPS in front

Only the `web` container is published, on port 8787 (`PORT`) of `127.0.0.1`
(`BIND_ADDRESS`): the proxy on the same machine reaches it, the internet does not. Your
proxy forwards everything to it. With Caddy on the same machine:

```
paperclip.example.org {
  reverse_proxy 127.0.0.1:8787
}
```

With nginx:

```nginx
server {
  listen 443 ssl;
  server_name paperclip.example.org;
  # ssl_certificate ... (certbot)
  client_max_body_size 40m;              # MAX_BODY_SIZE, the largest document plus room
  location / {
    proxy_pass http://127.0.0.1:8787;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto https;
    proxy_buffering off;                 # live updates and the AI chat stream
    proxy_read_timeout 1h;
  }
}
```

**`REAL_IP_FROM`** tells the `web` container which address your proxy's requests come
from, so it reads the visitor's address from `X-Forwarded-For`. Rate limits (sign-ups,
emails, reports) count per visitor only when this is right; otherwise every visitor shares
your proxy's address and one person can use up everyone's limit. A proxy on the same
machine reaches the container through Docker's network, from an address in
`172.16.0.0/12` (the default Docker networks). To check: `docker compose logs web` shows
each request's address; once `REAL_IP_FROM` is right, it is your visitor's, not
`172.x.0.1`. A proxy on another machine: its address.

A proxy on another machine needs `BIND_ADDRESS=0.0.0.0`, and then only that machine let
through to the port. A firewall such as ufw does not do it on its own: Docker's published
ports go around it.

## 4. Before you open it

- **Read the terms and the privacy policy** at `/terms` and `/privacy`. They are a starting
  point written for a free server run by one person or a small group, **not legal advice**.
  They say who you are (`OPERATOR_NAME`, `OPERATOR_EMAIL`), what is kept and why, the
  quota, and how long a deleted project waits (`PURGE_AFTER_DAYS`). If they do not fit
  your situation (a company, paid accounts, children, another country's rules), write
  your own and set `TERMS_URL` and `PRIVACY_URL`; raise `TERMS_VERSION` whenever they
  change, and everyone accepts them again before going on.
- In the EU, you are the controller of the personal data on your server. The email
  provider, and the host of the machine, process it for you: their own terms say how.
- **The source.** paperclip is under the AGPL: if you change it and people use your
  server, you must offer them your changed source. The landing page links to
  `SOURCE_URL` (this repository by default); point it at your fork if you change the code.
- Sign up with an address in `ADMIN_EMAILS`, confirm it, and open **Admin** from the menu.
  Do it before you open sign-ups. If someone signed up with that address first, signing
  in with a sign-in link sent to it takes the account back: Better Auth then drops the
  password they set.

## 5. Backups

`node api/dist/backup.js` (`npm run backup` outside Docker) copies the database with
SQLite's online backup, safe while people use the server, and the `uploads/`, `sources/`
and `published/` folders and the generated secret, into
`DATA_DIR/backups/paperclip-<time>/`. A file that did not change since the previous backup
is a hard link to it, so a daily backup costs the space of what changed. It keeps the last
`BACKUP_KEEP` (7). A backup without its `backup.json` was cut short and is ignored.

With Docker, the backups land in the `paperclip-data` volume, on the same disk as the data.
Put them on a folder of the machine instead, with a `docker-compose.override.yml`:

```yaml
services:
  api:
    environment:
      BACKUP_DIR: /backups
    volumes:
      - /srv/paperclip-backups:/backups
```

(The folder must be writable by the container's `node` user, uid 1000.) Then, in the
machine's crontab (or as two systemd timers, on a machine without cron):

```
# Every night: a backup, then the purge of projects deleted 30 days ago.
15 3 * * *  cd /srv/paperclip && docker compose exec -T api node api/dist/backup.js
45 3 * * *  cd /srv/paperclip && docker compose exec -T api node api/dist/purge.js
```

**The text of documents** (lot 33): `scripts/deploy.sh` runs
`docker compose exec -T api node api/dist/source-text.js` after each deploy, which reads
the library documents not read yet (those stored before lot 33; none afterwards). By hand:
the same command, or `npm run sources:text` outside Docker. Safe while the API runs.

**Copy them off the machine**: a backup on the same disk does not survive the disk. Any
tool that copies a folder works. With restic (deduplicated, encrypted):

```
30 4 * * *  restic -r s3:https://s3.example.org/paperclip backup /srv/paperclip-backups/$(ls /srv/paperclip-backups | tail -1)
```

With rclone, `rclone sync /srv/paperclip-backups remote:paperclip-backups`; with rsync,
add `-H` so the hard links stay links.

A backup holds everyone's data, and the secret when it was generated: store it encrypted,
where only you can read it.

## 6. Watching it

- **Uptime**: point a checker (Uptime Kuma, or any hosted one) at
  `https://paperclip.example.org/api/health/ready`. It answers 200 when the database answers
  and the disk has room (256 MB and 2% free), 503 `NOT_READY` saying which otherwise. A
  full disk is the failure a small server meets first.
- **Logs**: `docker compose logs api`. Start-up is one line; what follows is warnings and
  errors (each with the request's method and path, never its query string), and emails
  when there is no SMTP. The backup and the purge print one line each to whoever runs
  them: cron mails it to you, or add `>> /var/log/paperclip-cron.log 2>&1`. `LOG_FORMAT=json` writes one JSON
  object per line. `docker-compose.yml` keeps each container's log to five files of 10 MB.
- **A busy database** answers 503 `DATABASE_BUSY` and the app tries again by itself. A few
  in the logs are harmless; many mean the disk is too slow or something holds the
  database (a long `sqlite3` session, a backup tool copying the file directly).
- **Reports** arrive by email at every `ADMIN_EMAILS` address (at most 20 emails an hour)
  and wait on the admin page.

## 7. Upgrading

```sh
cd /srv/paperclip
sh scripts/deploy.sh
```

[`scripts/deploy.sh`](../scripts/deploy.sh) brings the checkout to `origin/main`, builds the
new images while the old containers serve, takes a backup, starts the new version (which
migrates) and waits for it to answer through its own nginx. If it does not, it starts the
previous images again and prints where the backup is. By hand, it is:

```sh
docker compose exec -T api node api/dist/backup.js     # a backup from just before
git pull
docker compose up -d --build                           # migrates, then starts
```

Read [STATUS.md](../STATUS.md) for what changed. A migration is never undone by starting
the older version: to go back, restore the backup taken before the upgrade (section 8)
with the older version's images.

### Deploying from GitHub

[`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml) deploys each push to `main`
(not one that changes only Markdown or `docs/`), or a run started by hand. It is one SSH
command: the images are built on the server, so the job only waits: about a minute and a
half when the code changed, a few seconds when nothing in the images did, three minutes
for the first build. It does not run the checks again: `npm run check` runs
before every commit, and a version that does not build or start leaves the running one in
place.

It needs three secrets in the repository (Settings › Secrets and variables › Actions):
`VPS_HOST`, `VPS_USER` and `VPS_SSH_KEY`, a private key made for it alone. Without them,
a push deploys nothing. On the server, its public key goes in the user's
`~/.ssh/authorized_keys` limited to the deploy, so that the key, if it leaks, can do
nothing else:

```
restrict,command="cd /srv/paperclip && sh scripts/deploy.sh" ssh-ed25519 AAAA... paperclip-deploy
```

The user needs Docker and the checkout (`git clone` of this repository, its `.env` beside
`docker-compose.yml`).

## 8. Restoring

With the API stopped, `restore.js` puts a backup back into `DATA_DIR`. An existing
database is never overwritten without `--replace`, and with it the current data moves to
`DATA_DIR/before-restore-<time>/`, never deleted.

```sh
docker compose stop api web
docker compose run --rm api node api/dist/restore.js /backups/paperclip-2026-12-01T03-15-00-000Z --replace
docker compose up -d                                   # migrates if the backup is older
```

Restoring from an off-site copy: copy the backup folder back into the backups folder
first. A restored server signs everyone in again only when it has the same `AUTH_SECRET`.

## 9. Running it day to day

- **A report**: open **Admin**, read the page, then **Remove the page** (it answers "This
  page was removed", its owner cannot publish it again until you restore it) or
  **Dismiss**. Reports can come from anyone; most are mistakes.
- **An account that abuses the server**: **Suspend**. It is signed out everywhere, cannot
  sign in or use AI apps, and every page it published is removed. Lifting the suspension
  lets it sign in; restore its pages one by one if they were fine.
- **A full server**: the admin page shows the storage by kind, the disk, and each
  account's share of its quota. Raise `QUOTA_MB` or the disk, or lower `MAX_USERS`.
  Everything an account writes counts in its quota, deleted projects included until the
  purge; once an account stores more than 110% of it, its changes are refused until it
  frees space (it can remove its deleted projects for good in Settings).
- **An account writing a lot, fast**: past `WRITE_MB_PER_HOUR`, its writes wait for the
  hour to pass (the app keeps them and sends them again). Someone who really writes that
  much is rare; a script is the usual reason, and **Suspend** is the answer.
- **Someone asks for their data or its deletion**: everyone can export everything and
  delete their account in Settings. Point them there; you can do it for them only by
  signing in as them, which you should not.

## What a public server does not do yet

These are on the follow-up list in [STATUS.md](../STATUS.md), with their reasons:

- Rate limits and the hourly write budget live in the API's memory: a restart resets them.
- `MAX_USERS` is counted, then the account created: sign-ups at the same moment can take
  the server a few accounts over it.
- One API process and one SQLite file: no second server, no Postgres.
- No external error reporting (Sentry and the like): the logs are the record.
- Friend requests are not emailed: people see them when they open paperclip.
