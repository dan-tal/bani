# syntax=docker/dockerfile:1
# Se construiește din rădăcina repo-ului (context ".." în docker-compose.yml), ca să vadă și .git.

# versiunea: numărul de commituri din git, deci fiecare push pe main = o versiune nouă.
# Se poate forța cu --build-arg VERSION=…; fără git în context iese „dev”, iar la un clone shallow, hash-ul scurt.
FROM alpine:3.21 AS version
RUN apk add --no-cache git && git config --global --add safe.directory '*'
ARG VERSION=
RUN --mount=type=bind,target=/src cd /src && \
    if [ -n "$VERSION" ]; then echo "$VERSION"; \
    elif git rev-parse --git-dir >/dev/null 2>&1; then \
      if [ "$(git rev-parse --is-shallow-repository)" = "true" ]; then git rev-parse --short HEAD; else git rev-list --count HEAD; fi; \
    else echo dev; fi > /VERSION && cat /VERSION

# build: vite produce dist/
FROM node:22-alpine AS build
WORKDIR /app
COPY app/package.json app/package-lock.json ./
RUN npm ci
COPY app/index.html app/vite.config.js ./
COPY app/public ./public
COPY app/src ./src
RUN npm run build

# runtime: express servește dist/ + API-ul (Yahoo Finance, parser CSV)
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production CSV_DIR=/data DATA_DIR=/data
COPY app/package.json app/package-lock.json ./
RUN npm ci --omit=dev
COPY app/server.js app/parse.js ./
COPY --from=build /app/dist ./dist
# CSV-ul IBKR și bugetul stau în /data: date personale, se montează ca volum, nu intră niciodată în imagine
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 8765
# Docker știe când serverul chiar răspunde, nu doar că a pornit containerul
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8765/healthz >/dev/null || exit 1
# la final, ca o versiune nouă să nu invalideze straturile de mai sus; server.js o citește din /app/VERSION
COPY --from=version /VERSION ./VERSION
CMD ["node", "server.js", "8765", "0.0.0.0"]
