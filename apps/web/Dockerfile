FROM node:24-bookworm AS builder
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY apps/api/package.json ./apps/api/
COPY apps/web/package.json ./apps/web/

RUN npm pkg delete scripts.prepare
RUN --mount=type=cache,target=/root/.npm \
    npm ci --ignore-scripts -w @pronolol/api -w @pronolol/web --no-audit --no-fund

COPY apps/api ./apps/api
COPY apps/web ./apps/web

ARG VITE_API_URL
RUN npm run generate:openapi -w @pronolol/api \
    && npm run generate:api -w @pronolol/web \
    && npm run build -w @pronolol/web

FROM caddy:2-alpine
COPY apps/web/caddy/Caddyfile /etc/caddy/Caddyfile
COPY --from=builder /app/apps/web/dist /srv
