#!/usr/bin/env bash
set -euo pipefail

IMAGE="dan4kl/bani"

cd "$(dirname "$0")"

# Pe Docker Hub se impinge intotdeauna doar tag-ul "latest", ca sa fie
# singurul pe care il trage docker-compose.yml de pe server (la fel ca la game).
# Datele personale (CSV IBKR, buget.json) NU intra in imagine: .dockerignore
# le exclude, iar pe server se monteaza ca volume (vezi docker-compose.yml).

echo "==> Build $IMAGE:latest (vite build se face in Dockerfile)"
docker build -t "$IMAGE:latest" .

echo "==> Push $IMAGE:latest"
docker push "$IMAGE:latest"

echo "==> Done: $IMAGE:latest"
echo "==> Pe server: docker compose pull && docker compose up -d"
