#!/usr/bin/env bash
# Cria os roles do PostgREST e aplica os schemas do mepriv.
# Pode ser executado novamente sempre que o SQL do projeto mudar.
set -Eeuo pipefail
cd "$(dirname "$0")"

if [[ ! -f .env ]]; then
  echo "ERRO: .env não encontrado em $(pwd)" >&2
  exit 1
fi
if [[ ! -f sql/schema.sql || ! -f sql/cortina.sql ]]; then
  echo "ERRO: SQL não encontrado em $(pwd)/sql" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1091
. ./.env
set +a
: "${AUTHENTICATOR_PASSWORD:?AUTHENTICATOR_PASSWORD ausente no .env}"

echo "==> Criando roles e schema extensions"
docker compose exec -T db psql -v ON_ERROR_STOP=1 \
  -v authenticator_password="$AUTHENTICATOR_PASSWORD" \
  -U postgres -d postgres <<'SQL'
select 'create role anon nologin noinherit'
where not exists (select 1 from pg_roles where rolname = 'anon')
\gexec
select 'create role authenticated nologin noinherit'
where not exists (select 1 from pg_roles where rolname = 'authenticated')
\gexec
select 'create role service_role nologin noinherit'
where not exists (select 1 from pg_roles where rolname = 'service_role')
\gexec

alter role anon nologin noinherit;
alter role authenticated nologin noinherit;
alter role service_role nologin noinherit;

select format('create role authenticator login password %L noinherit', :'authenticator_password')
where not exists (select 1 from pg_roles where rolname = 'authenticator')
\gexec
select format('alter role authenticator with login password %L noinherit', :'authenticator_password')
\gexec

grant anon, authenticated, service_role to authenticator;
grant usage on schema public to anon, authenticated, service_role, authenticator;
create schema if not exists extensions authorization postgres;
SQL

echo "==> Aplicando schema do painel admin"
docker compose exec -T db psql -v ON_ERROR_STOP=1 \
  -U postgres -d postgres < sql/schema.sql

echo "==> Aplicando schema do Cortina"
docker compose exec -T db psql -v ON_ERROR_STOP=1 \
  -U postgres -d postgres < sql/cortina.sql

docker compose exec -T db psql -v ON_ERROR_STOP=1 \
  -U postgres -d postgres -c "notify pgrst, 'reload schema';" >/dev/null

echo "==> SQL aplicado com sucesso"
