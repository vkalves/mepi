#!/usr/bin/env bash
# Verifica se o PostgREST responde localmente e/ou pelo HTTPS público.
set -Eeuo pipefail
cd "$(dirname "$0")"

MODE="all"
case "${1:-}" in
  --local)  MODE="local" ;;
  --public) MODE="public" ;;
  "")       MODE="all" ;;
  *)
    echo "Uso: $0 [--local|--public]" >&2
    exit 2
    ;;
esac

if [[ ! -f .env ]]; then
  echo "ERRO: .env não encontrado em $(pwd)" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1091
. ./.env
set +a
: "${DB_HOST:?DB_HOST ausente no .env}"
: "${ANON_KEY:?ANON_KEY ausente no .env}"

rpc_local() {
  curl -sS --max-time 10 \
    -X POST "http://127.0.0.1:8080/rest/v1/rpc/admin_get_session" \
    -H "Content-Type: application/json" \
    -H "apikey: $ANON_KEY" \
    -H "Authorization: Bearer $ANON_KEY" \
    --data '{"p_token":""}'
}

rpc_public() {
  curl -sS --max-time 10 \
    -X POST "https://$DB_HOST/rest/v1/rpc/admin_get_session" \
    -H "Content-Type: application/json" \
    -H "apikey: $ANON_KEY" \
    -H "Authorization: Bearer $ANON_KEY" \
    --data '{"p_token":""}'
}

check_local() {
  local i body=""
  for i in $(seq 1 30); do
    if body="$(rpc_local 2>/dev/null)"; then
      if grep -Eq '"user"[[:space:]]*:[[:space:]]*null' <<<"$body"; then
        echo "OK: PostgREST local respondeu {\"user\": null}"
        return 0
      fi
    fi
    sleep 2
  done
  echo "FALHOU: PostgREST local não respondeu em http://127.0.0.1:8080" >&2
  echo "Última resposta: ${body:-<vazia>}" >&2
  echo "Veja: docker compose logs --tail=100 postgrest caddy" >&2
  return 1
}

check_public() {
  local i body=""
  for i in $(seq 1 12); do
    if body="$(rpc_public 2>/dev/null)"; then
      if grep -Eq '"user"[[:space:]]*:[[:space:]]*null' <<<"$body"; then
        echo "OK: HTTPS público respondeu em https://$DB_HOST"
        return 0
      fi
    fi
    sleep 3
  done
  echo "FALHOU: HTTPS público ainda não respondeu em https://$DB_HOST" >&2
  echo "Última resposta: ${body:-<vazia>}" >&2
  echo "Confira: security group 80/443, DNS de $DB_HOST e 'docker compose logs caddy'." >&2
  return 1
}

case "$MODE" in
  local)  check_local ;;
  public) check_public ;;
  all)    check_local; check_public ;;
esac
