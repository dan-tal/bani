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
CMD ["node", "server.js", "8765", "0.0.0.0"]
