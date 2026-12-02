#!/usr/bin/env bash
# Instalador do banco próprio do mepriv.com
# Postgres 16 + PostgREST + Caddy em Ubuntu 24.04.
#
# Uso:
#   sudo bash install.sh
#   sudo bash install.sh --host db.mepriv.com --email seu@email.com
#
set -Eeuo pipefail
IFS=$'\n\t'

REPO="${REPO:-vkalves/mepi}"
BRANCH="${BRANCH:-main}"
APP_DIR="${APP_DIR:-/opt/mepriv}"

DB_HOST_ARG="${DB_HOST:-}"
ACME_EMAIL_ARG="${ACME_EMAIL:-}"
BRANCH_ARG=""

log()  { printf '\n\033[1;32m==> %s\033[0m\n' "$*"; }
warn() { printf '\n\033[1;33mAVISO: %s\033[0m\n' "$*" >&2; }
die()  { printf '\n\033[1;31mERRO: %s\033[0m\n' "$*" >&2; exit 1; }

usage() {
  cat <<'EOF'
Uso: sudo bash install.sh [opções]

Opções:
  --host HOST      Domínio do banco (padrão: db.<IP-publico>.sslip.io)
  --email EMAIL    E-mail para o Let's Encrypt (padrão: admin@mepriv.com)
  --branch BRANCH  Branch do GitHub a instalar (padrão: main)
  -h, --help       Mostra esta ajuda
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --host)     DB_HOST_ARG="${2:-}"; shift 2 ;;
    --host=*)   DB_HOST_ARG="${1#*=}"; shift ;;
    --email)    ACME_EMAIL_ARG="${2:-}"; shift 2 ;;
    --email=*)  ACME_EMAIL_ARG="${1#*=}"; shift ;;
    --branch)   BRANCH_ARG="${2:-}"; shift 2 ;;
    --branch=*) BRANCH_ARG="${1#*=}"; shift ;;
    -h|--help)  usage; exit 0 ;;
    *) die "Opção desconhecida: $1" ;;
  esac
done

[[ "${EUID:-$(id -u)}" -eq 0 ]] || die "Execute com sudo."

. /etc/os-release
[[ "${ID:-}" == "ubuntu" ]] || die "Este instalador foi feito para Ubuntu 24.04."

if [[ -n "$BRANCH_ARG" ]]; then
  BRANCH="$BRANCH_ARG"
fi

trap 'printf "\n\033[1;31mFalha inesperada na linha %s.\033[0m\n" "$LINENO" >&2' ERR

export DEBIAN_FRONTEND=noninteractive
export NEEDRESTART_MODE=a

log "Instalando dependências básicas"
apt-get update -y -o DPkg::Lock::Timeout=180
apt-get install -y -o DPkg::Lock::Timeout=180 \
  ca-certificates curl gnupg tar gzip openssl cron

if command -v ufw >/dev/null 2>&1 && ufw status 2>/dev/null | grep -q '^Status: active'; then
  log "Liberando portas 22, 80 e 443 no ufw"
  ufw allow 22/tcp >/dev/null
  ufw allow 80/tcp >/dev/null
  ufw allow 443/tcp >/dev/null
fi

install_docker() {
  if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
    systemctl enable --now docker >/dev/null 2>&1 || true
    return 0
  fi

  log "Instalando Docker Engine"
  apt-get install -y -o DPkg::Lock::Timeout=180 ca-certificates curl gnupg
  install -m 0755 -d /etc/apt/keyrings
  rm -f /etc/apt/keyrings/docker.gpg
  curl -fsSL --retry 3 https://download.docker.com/linux/ubuntu/gpg \
    | gpg --batch --yes --dearmor -o /etc/apt/keyrings/docker.gpg
  chmod a+r /etc/apt/keyrings/docker.gpg

  local arch codename
  arch="$(dpkg --print-architecture)"
  codename="${VERSION_CODENAME:?}"
  printf 'deb [arch=%s signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu %s stable\n' \
    "$arch" "$codename" > /etc/apt/sources.list.d/docker.list

  apt-get update -y -o DPkg::Lock::Timeout=180
  apt-get install -y -o DPkg::Lock::Timeout=180 \
    docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
  systemctl enable --now docker
}
install_docker

if [[ "$(free -m | awk '/^Swap:/ {print $2}')" -lt 1024 ]]; then
  log "Criando swap de 2 GB (necessário em instâncias de 1 GB)"
  if [[ ! -f /swapfile ]]; then
    fallocate -l 2G /swapfile 2>/dev/null || dd if=/dev/zero of=/swapfile bs=1M count=2048 status=none
    chmod 600 /swapfile
    mkswap /swapfile >/dev/null
  fi
  if ! swapon --show=NAME --noheadings 2>/dev/null | grep -qx '/swapfile'; then
    swapon /swapfile
  fi
  grep -q '^/swapfile ' /etc/fstab || printf '/swapfile none swap sw 0 0\n' >> /etc/fstab
fi

mkdir -p "$APP_DIR/sql" "$APP_DIR/backups"

if [[ -f "$APP_DIR/.env" ]]; then
  log "Reaproveitando segredos existentes em $APP_DIR/.env"
  set -a
  # shellcheck disable=SC1091
  . "$APP_DIR/.env"
  set +a
fi

if [[ -n "$DB_HOST_ARG" ]]; then
  DB_HOST="$DB_HOST_ARG"
fi
if [[ -n "$ACME_EMAIL_ARG" ]]; then
  ACME_EMAIL="$ACME_EMAIL_ARG"
fi

DB_HOST="${DB_HOST:-}"
ACME_EMAIL="${ACME_EMAIL:-admin@mepriv.com}"
BACKUP_OWNER="${BACKUP_OWNER:-${SUDO_USER:-}}"
if [[ -z "$BACKUP_OWNER" || "$BACKUP_OWNER" == "root" ]]; then
  BACKUP_OWNER="ubuntu"
fi

if [[ -z "$DB_HOST" ]]; then
  log "Detectando o IP público da instância"
  public_ip=""
  for url in \
    https://checkip.amazonaws.com \
    https://api.ipify.org \
    https://ifconfig.me/ip; do
    public_ip="$(curl -4 -fsS --max-time 10 "$url" 2>/dev/null | tr -d '[:space:]' || true)"
    if [[ "$public_ip" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]]; then
      break
    fi
    public_ip=""
  done
  [[ -n "$public_ip" ]] || die "Não consegui detectar o IP público. Rode novamente com --host db.SEUDOMINIO.com"
  DB_HOST="db.${public_ip}.sslip.io"
fi

DB_HOST="${DB_HOST#http://}"
DB_HOST="${DB_HOST#https://}"
DB_HOST="${DB_HOST%%/*}"
DB_HOST="${DB_HOST%.}"
DB_HOST="$(printf '%s' "$DB_HOST" | tr '[:upper:]' '[:lower:]')"
[[ "$DB_HOST" =~ ^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$ ]] || die "Host inválido: $DB_HOST"

POSTGRES_PASSWORD="${POSTGRES_PASSWORD:-$(openssl rand -hex 24)}"
AUTHENTICATOR_PASSWORD="${AUTHENTICATOR_PASSWORD:-$(openssl rand -hex 24)}"
JWT_SECRET="${JWT_SECRET:-$(openssl rand -hex 32)}"
CORTINA_IP_SALT="${CORTINA_IP_SALT:-$(openssl rand -hex 32)}"

b64url() {
  printf '%s' "$1" | openssl base64 -A | tr '+/' '-_' | tr -d '='
}

make_anon_key() {
  local secret="$1" now exp header payload signing signature
  now="$(date +%s)"
  exp="$((now + 315360000))"
  header='{"alg":"HS256","typ":"JWT"}'
  payload="{\"role\":\"anon\",\"iss\":\"supabase\",\"iat\":${now},\"exp\":${exp}}"
  signing="$(b64url "$header").$(b64url "$payload")"
  signature="$(printf '%s' "$signing" | openssl dgst -sha256 -hmac "$secret" -binary | openssl base64 -A | tr '+/' '-_' | tr -d '=')"
  printf '%s.%s' "$signing" "$signature"
}

verify_anon_key() {
  local key="$1" secret="$2" signing signature expected
  [[ "$key" == *.*.* ]] || return 1
  signing="${key%.*}"
  signature="${key##*.}"
  expected="$(printf '%s' "$signing" | openssl dgst -sha256 -hmac "$secret" -binary | openssl base64 -A | tr '+/' '-_' | tr -d '=')"
  [[ "$signature" == "$expected" ]]
}

if [[ -z "${ANON_KEY:-}" ]] || ! verify_anon_key "$ANON_KEY" "$JWT_SECRET"; then
  ANON_KEY="$(make_anon_key "$JWT_SECRET")"
fi

ADMIN_USER="valdickalves19@gmail.com"
ADMIN_PASSWORD="${ADMIN_PASSWORD:-}"
ADMIN_PASSWORD_SET="${ADMIN_PASSWORD_SET:-0}"
admin_password_generated=0
admin_password_changed=0
admin_password_to_apply=0

prompt_admin_password() {
  local first second attempt
  if [[ ! -t 0 ]]; then
    ADMIN_PASSWORD="$(openssl rand -hex 10)"
    admin_password_generated=1
    printf '\nSenha gerada para o painel /admin: %s\n' "$ADMIN_PASSWORD"
    printf 'Anote agora; ela nao fica salva no servidor.\n'
    return 0
  fi

  printf '\n\033[1;36m==> Senha do painel /admin\033[0m\n'
  printf 'Usuario: %s\n' "$ADMIN_USER"
  printf 'Digite a senha que voce quer usar (ou Enter para gerar uma):\n'
  for attempt in 1 2 3; do
    printf 'Senha: '
    IFS= read -rs first || first=''
    printf '\n'
    if [[ -z "$first" ]]; then
      ADMIN_PASSWORD="$(openssl rand -hex 10)"
      admin_password_generated=1
      printf '\nSenha gerada para o painel /admin: %s\n' "$ADMIN_PASSWORD"
      printf 'Anote agora; ela nao fica salva no servidor.\n'
      return 0
    fi
    if [[ ${#first} -lt 6 || ${#first} -gt 128 ]]; then
      printf 'A senha precisa ter entre 6 e 128 caracteres.\n'
      continue
    fi
    printf 'Confirme a senha: '
    IFS= read -rs second || second=''
    printf '\n'
    if [[ "$first" == "$second" ]]; then
      ADMIN_PASSWORD="$first"
      return 0
    fi
    printf 'As senhas nao conferem. Tente novamente.\n'
  done
  die "Nao foi possivel definir a senha do administrador."
}

if [[ "$ADMIN_PASSWORD_SET" != "1" ]]; then
  if [[ -z "$ADMIN_PASSWORD" ]]; then
    prompt_admin_password
  else
    printf '\nUsando a senha de administrador fornecida em ADMIN_PASSWORD.\n'
  fi
  admin_password_to_apply=1
elif [[ -n "$ADMIN_PASSWORD" ]]; then
  admin_password_to_apply=1
fi

umask 077
cat > "$APP_DIR/.env" <<EOF
DB_HOST=$DB_HOST
ACME_EMAIL=$ACME_EMAIL
POSTGRES_PASSWORD=$POSTGRES_PASSWORD
AUTHENTICATOR_PASSWORD=$AUTHENTICATOR_PASSWORD
JWT_SECRET=$JWT_SECRET
ANON_KEY=$ANON_KEY
CORTINA_IP_SALT=$CORTINA_IP_SALT
BACKUP_OWNER=$BACKUP_OWNER
ADMIN_PASSWORD_SET=${ADMIN_PASSWORD_SET:-0}
EOF
chmod 600 "$APP_DIR/.env"

if id "$BACKUP_OWNER" >/dev/null 2>&1; then
  chown -R "$BACKUP_OWNER" "$APP_DIR/backups"
fi

cat > "$APP_DIR/vercel-env.txt" <<EOF
SUPABASE_URL=https://$DB_HOST
SUPABASE_PUBLISHABLE_KEY=$ANON_KEY
CORTINA_IP_SALT=$CORTINA_IP_SALT
EOF
chmod 600 "$APP_DIR/vercel-env.txt"

log "Baixando arquivos do projeto ($REPO/$BRANCH)"
tmp_dir="$(mktemp -d)"
trap 'rm -rf "$tmp_dir"' EXIT
curl -fsSL --retry 3 \
  "https://codeload.github.com/${REPO}/tar.gz/refs/heads/${BRANCH}" \
  -o "$tmp_dir/mepi.tar.gz"
tar -xzf "$tmp_dir/mepi.tar.gz" -C "$tmp_dir"
src_dir="$(find "$tmp_dir" -mindepth 1 -maxdepth 1 -type d -print -quit)"
[[ -n "$src_dir" && -d "$src_dir/deploy/aws" ]] || die "Pacote baixado não contém deploy/aws."

install -m 0644 "$src_dir/deploy/aws/docker-compose.yml" "$APP_DIR/docker-compose.yml"
install -m 0644 "$src_dir/deploy/aws/Caddyfile" "$APP_DIR/Caddyfile"
install -m 0755 "$src_dir/deploy/aws/bootstrap.sh" "$APP_DIR/bootstrap.sh"
install -m 0755 "$src_dir/deploy/aws/backup.sh" "$APP_DIR/backup.sh"
install -m 0755 "$src_dir/deploy/aws/verify.sh" "$APP_DIR/verify.sh"
install -m 0644 "$src_dir/deploy/aws/README.md" "$APP_DIR/README.md"
install -m 0644 "$src_dir/deploy/aws/.env.example" "$APP_DIR/.env.example"
install -m 0644 "$src_dir/supabase/schema.sql" "$APP_DIR/sql/schema.sql"
install -m 0644 "$src_dir/supabase/cortina.sql" "$APP_DIR/sql/cortina.sql"

cat > /etc/cron.d/mepriv-backup <<EOF
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
17 3 * * * root $APP_DIR/backup.sh >> /var/log/mepriv-backup.log 2>&1
EOF
chmod 0644 /etc/cron.d/mepriv-backup
touch /var/log/mepriv-backup.log
chmod 600 /var/log/mepriv-backup.log
systemctl enable --now cron >/dev/null 2>&1 || true

cd "$APP_DIR"
docker compose config --quiet

log "Baixando imagens Docker (Postgres, PostgREST e Caddy)"
docker compose pull db postgrest caddy

log "Iniciando o Postgres"
docker compose up -d db

wait_for_db() {
  local i
  for i in $(seq 1 90); do
    if docker compose exec -T db pg_isready -U postgres -d postgres >/dev/null 2>&1; then
      return 0
    fi
    sleep 2
  done
  docker compose logs --tail=80 db || true
  return 1
}
wait_for_db || die "O Postgres não iniciou."

apply_admin_password() {
  local escaped
  [[ "$admin_password_to_apply" -eq 1 ]] || return 0

  log "Definindo a senha do administrador principal"
  escaped="${ADMIN_PASSWORD//\\/\\\\}"
  escaped="${escaped//\'/\\\'}"
  {
    printf "\\set admin_password '%s'\n" "$escaped"
    cat <<'SQL'
update public.admin_users
set password_hash = extensions.crypt(:'admin_password', extensions.gen_salt('bf', 10))
where username = 'valdickalves19@gmail.com';
SQL
  } | docker compose exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d postgres >/dev/null

  if grep -q '^ADMIN_PASSWORD_SET=' .env; then
    sed -i 's/^ADMIN_PASSWORD_SET=.*/ADMIN_PASSWORD_SET=1/' .env
  else
    printf 'ADMIN_PASSWORD_SET=1\n' >> .env
  fi
  ADMIN_PASSWORD_SET=1
  admin_password_changed=1
  admin_password_to_apply=0
}

log "Criando usuários, tabelas e funções"
./bootstrap.sh
apply_admin_password

log "Subindo API e HTTPS"
docker compose up -d
docker compose restart caddy >/dev/null

if ./verify.sh --local; then
  log "Banco local OK"
else
  docker compose logs --tail=80 db postgrest caddy || true
  die "O banco não respondeu localmente."
fi

log "Testando HTTPS público (pode levar alguns minutos na primeira vez)"
public_ok=0
if ./verify.sh --public; then
  log "HTTPS público OK"
  public_ok=1
else
  warn "O HTTPS público ainda não respondeu. Confira o security group (portas 80 e 443) e os logs:"
  warn "  cd $APP_DIR && docker compose logs --tail=100 caddy"
fi

if [[ "$public_ok" -eq 1 ]]; then
  titulo="Banco do mepriv instalado e verificado"
else
  titulo="Banco do mepriv instalado (HTTPS público pendente)"
fi

admin_resumo="Usuario do /admin: $ADMIN_USER"
if [[ "$admin_password_changed" -eq 1 ]]; then
  if [[ "$admin_password_generated" -eq 1 ]]; then
    admin_resumo="$admin_resumo
Senha do /admin:  $ADMIN_PASSWORD  <-- anote agora"
  else
    admin_resumo="$admin_resumo
Senha do /admin:  a que voce digitou"
  fi
fi

cat <<EOF

============================================================
 $titulo
============================================================
Host:  https://$DB_HOST
Chave: $ANON_KEY
Salt:  $CORTINA_IP_SALT
$admin_resumo

Os valores para a Vercel estão em:
  sudo cat $APP_DIR/vercel-env.txt

Próximo passo (Vercel):
  1. Settings -> Environment Variables
  2. Substitua SUPABASE_URL e SUPABASE_PUBLISHABLE_KEY
  3. Adicione ou substitua CORTINA_IP_SALT
  4. Deployments -> Redeploy

O link do Instagram continua:
  https://www.mepriv.com/g/SEU-LINK

Comandos úteis:
  cd $APP_DIR
  sudo ./verify.sh
  sudo ./backup.sh
  sudo docker compose logs -f --tail=100
============================================================
EOF
