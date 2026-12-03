#!/bin/sh
# Deploys what is on origin/main to the paperclip running from this checkout, with Docker
# Compose: the steps of docs/deploy.md's "Upgrading", plus a way back.
#
#   1. Bring the checkout to origin/main, then run that version of this script.
#   2. Build the new images while the running containers keep serving.
#   3. Take a backup (the new API migrates the database when it starts).
#   4. Start the new containers, and wait for the app to answer through its own nginx.
#   5. If it does not, start the previous images again and say where the backup is.
#
# Run it by hand from the checkout (`sh scripts/deploy.sh`), or from GitHub Actions
# (.github/workflows/deploy.yml) through an SSH key that can run nothing else. A deploy
# that fails before step 4 leaves the running version alone.

set -eu
cd "$(dirname "$0")/.."

if [ -z "${PAPERCLIP_DEPLOY_UPDATED:-}" ]; then
  git fetch --quiet origin main
  git reset --quiet --hard origin/main
  PAPERCLIP_DEPLOY_UPDATED=1 exec sh scripts/deploy.sh
fi

echo "Deploying paperclip $(git log -1 --format='%h %s' | cut -c1-90)"
[ -f .env ] || { echo ".env is missing next to docker-compose.yml: see docs/deploy.md, section 2."; exit 1; }
started=$(date +%s)

# What runs now, kept under :previous to go back to.
for s in api web; do
  id=$(docker compose images -q "$s" 2>/dev/null | head -n1)
  if [ -n "$id" ]; then docker tag "$id" "paperclip-$s:previous"; fi
done

echo "Building..."
docker compose build --quiet

backup=""
if [ -n "$(docker compose ps -q --status running api)" ]; then
  echo "Backing up before the migrations..."
  said=$(docker compose exec -T api node api/dist/backup.js)
  echo "$said"
  # "[backup] /data/backups/paperclip-<time>: the database and ..."
  backup=$(echo "$said" | sed -n 's/^\[backup\] \([^:]*\): the database.*/\1/p' | head -n1)
fi

# `up` waits for the API's health check (web depends on it), and fails when it never passes.
echo "Starting..."
ok=1
docker compose up -d --remove-orphans --wait --wait-timeout 120 || ok=0
if [ "$ok" = 1 ]; then
  port=$(docker compose port web 8080 | tail -n1)
  curl -fsS --max-time 10 "http://$port/api/health/ready" > /dev/null || ok=0
fi

if [ "$ok" = 0 ]; then
  echo "The new version does not answer. Its API's last lines:"
  docker compose logs --tail 30 api || true
  if docker image inspect paperclip-api:previous > /dev/null 2>&1; then
    echo "Starting the previous version again..."
    docker tag paperclip-api:previous paperclip-api:latest
    docker tag paperclip-web:previous paperclip-web:latest
    docker compose up -d --no-build --wait --wait-timeout 120 \
      || echo "The previous version does not start either: look at the server."
    echo "If the new version migrated the database, the previous one may need the backup"
    echo "taken before: ${backup:-none} (docs/deploy.md, section 8)."
  fi
  exit 1
fi

# Lot 33: the text of library documents not read yet (those stored before lot 33; none on
# later deploys). Safe while the API runs; a failure leaves the deploy done.
docker compose exec -T api node api/dist/source-text.js \
  || echo "Reading documents' text failed: run it again (docs/deploy.md, npm run sources:text)."

docker image prune -f > /dev/null
echo "Deployed in $(( $(date +%s) - started ))s."
docker compose ps --format '{{.Service}}: {{.Status}}'
