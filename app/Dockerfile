# build: vite produce dist/
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html vite.config.js ./
COPY public ./public
COPY src ./src
RUN npm run build

# runtime: express servește dist/ + API-ul (Yahoo Finance, parser CSV)
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production CSV_DIR=/data DATA_DIR=/data
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY server.js parse.js ./
COPY --from=build /app/dist ./dist
# CSV-ul IBKR și bugetul stau în /data: date personale, se montează ca volum, nu intră niciodată în imagine
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 8765
# Docker (și Watchtower) știu când serverul chiar răspunde, nu doar că a pornit containerul
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8765/healthz >/dev/null || exit 1
# versiunea vine de la deploy.sh (--build-arg); stă la final ca să nu invalideze cache-ul straturilor de mai sus
ARG VERSION=dev
ENV APP_VERSION=$VERSION
LABEL org.opencontainers.image.version=$VERSION
CMD ["node", "server.js", "8765", "0.0.0.0"]
