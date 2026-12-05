#!/bin/sh
# Construction du site, sur Vercel (vercel.json) comme sur Clever Cloud (CC_POST_BUILD_HOOK="sh scripts/build.sh") :
# migration de la base (marqueur « dev » retiré d'abord, sinon Payload refuse de migrer), puis build Next.
set -e
if [ -n "$PAYLOAD_SECRET" ] && [ -n "$DATABASE_URL" ]; then
  PAYLOAD_MIGRATING=true pnpm payload run src/scripts/prepare-migrate.ts
  pnpm payload migrate
else
  echo "⚠ PAYLOAD_SECRET ou DATABASE_URL absent des variables de l'hébergeur : migration ignorée, le site ne pourra pas lire la base."
fi
if [ -n "$CC_APP_ID" ] && [ -r /proc/meminfo ]; then
  # Clever Cloud : Node reçoit 45 % de la mémoire de la machine. La compilation consomme en plus
  # environ 600 Mo hors de cette limite (mesuré : 1,56 Go au total pour 900 Mo donnés à Node) ;
  # au-delà, la construction est tuée sans message.
  MEM_MB=$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo)
  HEAP=$((MEM_MB * 45 / 100)); [ "$HEAP" -gt 8000 ] && HEAP=8000
  echo "Construction : ${MEM_MB} Mo de mémoire, ${HEAP} Mo pour Node."
  # En deux étapes : la compilation rend sa mémoire avant la génération des pages. En une seule,
  # les deux s'additionnent et la génération reste bloquée sur une machine de 2 Go (constaté avec Next 15.5).
  export NEXT_TELEMETRY_DISABLED=1 NODE_OPTIONS="--no-deprecation --max-old-space-size=$HEAP"
  pnpm exec next build --experimental-build-mode compile
  pnpm exec next build --experimental-build-mode generate
else
  pnpm build
fi
