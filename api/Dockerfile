# The API: NestJS on Node, with its SQLite file, uploads and generated secret in /data.
# Build from the repository root, which holds the lockfile and core:
#   docker build -f api/Dockerfile .
# Any Node image from 22.18 on works.
ARG NODE_IMAGE=node:24-bookworm-slim

FROM ${NODE_IMAGE} AS build
WORKDIR /app
# Build tools, in case better-sqlite3 has no prebuilt binary for this platform.
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
COPY core/package.json core/
COPY api/package.json api/
COPY web/package.json web/
RUN npm ci --workspace @paperclip/core --workspace @paperclip/api
COPY core core
COPY api api
RUN npm run build -w core && npm run build -w api
# What runs: the production dependencies and the two builds, laid out as in the repository
# (node_modules/@paperclip/core is a link to core/).
RUN npm ci --omit=dev --workspace @paperclip/core --workspace @paperclip/api \
 && mkdir -p /out/core /out/api \
 && cp -a package.json node_modules /out/ \
 && cp -a core/package.json core/dist /out/core/ \
 && cp -a api/package.json api/dist /out/api/ \
 && if [ -d api/node_modules ]; then cp -a api/node_modules /out/api/; fi

FROM ${NODE_IMAGE}
ENV NODE_ENV=production DATA_DIR=/data PORT=8787 HOST=0.0.0.0
WORKDIR /app
COPY --from=build /out ./
RUN mkdir -p /data && chown node:node /data
VOLUME /data
USER node
EXPOSE 8787
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --start-interval=2s CMD node -e "fetch('http://127.0.0.1:8787/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Migrations run as their own step before the API starts; the API never migrates, and
# refuses to start on a database that is not up to date.
CMD ["sh", "-c", "node api/dist/migrate.js && exec node api/dist/main.js"]
