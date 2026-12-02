#!/usr/bin/env bash
# Backup diário do Postgres do mepriv.
# O install.sh agenda este script para rodar todos os dias às 03:17 UTC.
set -Eeuo pipefail
cd "$(dirname "$0")"

if [[ ! -f .env ]]; then
  echo "ERRO: .env não encontrado em $(pwd)" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1091
. ./.env
set +a
BACKUP_OWNER="${BACKUP_OWNER:-ubuntu}"

umask 077
mkdir -p backups

exec 9>/var/lock/mepriv-backup.lock
if ! flock -n 9; then
  echo "Backup já em execução; saindo."
  exit 0
fi

stamp="$(date -u +%Y%m%d-%H%M%S)"
dump="backups/mepriv-$stamp.sql.gz"
tmp="$dump.tmp"
trap 'rm -f "$tmp"' EXIT

echo "==> Gerando $dump"
docker compose exec -T db pg_dump -U postgres -d postgres \
  --clean --if-exists --no-owner | gzip -9 > "$tmp"
mv "$tmp" "$dump"

cp .env "backups/env-$stamp.txt"
chmod 600 "$dump" "backups/env-$stamp.txt"

if id "$BACKUP_OWNER" >/dev/null 2>&1; then
  chown "$BACKUP_OWNER" backups "$dump" "backups/env-$stamp.txt"
  chmod 700 backups
fi

find backups -maxdepth 1 -type f \
  \( -name 'mepriv-*.sql.gz' -o -name 'env-*.txt' \) -mtime +13 -delete

echo "==> Backup concluído: $(du -h "$dump" | cut -f1) $dump"
