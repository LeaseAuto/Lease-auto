#!/bin/bash -l
# Automatisations quotidiennes sur Clever Cloud (clevercloud/cron.json, 6 h UTC) : rappels de rendez-vous,
# relances, demandes d'avis… Équivalent du cron de vercel.json.
# Clever Cloud lance la tâche sur chaque instance : seule la première appelle le site, pour ne rien envoyer en double.
[ "${INSTANCE_NUMBER:-0}" = "0" ] || exit 0
if [ -z "$CRON_SECRET" ]; then
  echo "CRON_SECRET absent : automatisations non lancées." >&2
  exit 1
fi
curl -fsS --max-time 300 -H "Authorization: Bearer $CRON_SECRET" "http://127.0.0.1:${PORT:-8080}/api/cron"
