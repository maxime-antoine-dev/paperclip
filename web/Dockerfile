# The web app: the built React PWA, served by nginx, which also forwards /api to the API.
# Build from the repository root, which holds the lockfile and core:
#   docker build -f web/Dockerfile .
ARG NODE_IMAGE=node:24-bookworm-slim
ARG NGINX_IMAGE=nginx:1.28-alpine

FROM ${NODE_IMAGE} AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY core/package.json core/
COPY api/package.json api/
COPY web/package.json web/
RUN npm ci --workspace @paperclip/core --workspace @paperclip/web
COPY core core
COPY web web
RUN npm run build -w web

FROM ${NGINX_IMAGE}
# Filled into the template when the container starts (see nginx.conf.template).
ENV API_URL=http://api:8787 MAX_BODY_SIZE=40m REAL_IP_FROM=127.0.0.1/32
COPY web/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/web/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --start-interval=2s CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1
