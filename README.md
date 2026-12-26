# bani

Aplicația „Portofoliu IBKR”: portofoliul din extrasul Interactive Brokers, Plan 20 ani, Repere, Buget lunar. Codul e în `app/` (Express + React/Vite).

## Cum ajunge o modificare pe server

Nu mai e nevoie de `git pull` sau `deploy.sh`.

1. Modificarea se face pe GitHub, pe ramura `main`.
2. Dockhand, pe server, verifică repo-ul la câteva minute. Când vede un commit nou, construiește imaginea din `app/Dockerfile` (contextul e rădăcina repo-ului) și repornește containerul `bani` după `app/docker-compose.yml`.
3. Versiunea din josul aplicației (și de la `/api/version`) e numărul de commituri de pe `main`, deci crește la fiecare push.

## Stack-ul din Dockhand

- Repo: `dan-tal/bani`, ramura `main`, fișierul compose `app/docker-compose.yml`.
- Port 3333 pe server → 8765 în container; Traefik: `bani.casatd.org`, rețeaua externă `proxy`.
- Date (rămân doar pe server, nu intră în git și nici în imagine):
  - `/docker/stacks/bani/data` → `/data`: CSV-ul IBKR încărcat din aplicație, `buget.json`, setările planului, cache-ul. Trebuie să fie scriibil de uid 1000.
  - `/docker/stacks/bani/csv` → `/csv` (doar citire).

## Local

```
cd app && npm ci && npm run build && node server.js 8765
```

Datele locale stau în `app/data/` (ignorat de git; repo-ul e public).
