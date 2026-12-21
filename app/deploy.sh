#!/usr/bin/env bash
set -euo pipefail

IMAGE="dan4kl/bani"

cd "$(dirname "$0")"

# Versiunea: un număr în fișierul VERSION (nu e în git, vezi .gitignore), crescut cu 1 la fiecare deploy.
# Se scrie în fișier doar după ce build-ul și push-ul au reușit, ca un deploy eșuat să nu „consume” un număr.
# În imagine ajunge prin --build-arg (APP_VERSION) și se vede jos în aplicație și la /api/version.
CUR=$(tr -d '[:space:]' < VERSION 2>/dev/null || true)
CUR=${CUR:-0}
if ! [[ "$CUR" =~ ^[0-9]+$ ]]; then echo "VERSION trebuie să conțină doar un număr (acum: '$CUR')" >&2; exit 1; fi
VERSION=$((CUR + 1))

# Pe Docker Hub se impinge "latest" (singurul pe care il trage docker-compose.yml / Watchtower de pe server,
# la fel ca la game) si, in plus, tag-ul cu versiunea, ca sa poti reveni la o versiune anterioara.
# Datele personale (CSV IBKR, buget.json) NU intra in imagine: .dockerignore
# le exclude, iar pe server se monteaza ca volume (vezi docker-compose.yml).

echo "==> Build $IMAGE:$VERSION (vite build se face in Dockerfile)"
docker build --build-arg VERSION="$VERSION" -t "$IMAGE:$VERSION" -t "$IMAGE:latest" .

echo "==> Push $IMAGE:$VERSION si $IMAGE:latest"
docker push "$IMAGE:$VERSION"
docker push "$IMAGE:latest"

echo "$VERSION" > VERSION
echo "==> Done: $IMAGE:$VERSION (si latest)"
echo "==> Pe server: docker compose pull && docker compose up -d (sau asteapta Watchtower)"
