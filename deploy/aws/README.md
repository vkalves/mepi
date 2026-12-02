# Banco próprio do mepriv na AWS

Este pacote troca o Supabase por um banco Postgres rodando em uma única
instância Ubuntu na AWS. **O endereço dos links não muda**: o Instagram
continua usando `https://www.mepriv.com/g/SEU-LINK`. A AWS fica apenas atrás
do site, como banco de dados.

O que roda na instância:

- **Postgres 16** — os dados;
- **PostgREST 16.6** — a mesma API `/rest/v1/rpc/...` que o site já usa;
- **Caddy** — HTTPS automático e proxy;
- **Docker Compose** — sobe e reinicia tudo sozinho.

## Resumo rápido

1. Crie uma instância **Ubuntu 24.04**, tipo `t3.micro`, com IP elástico.
2. Libere no security group as portas **22** (seu IP), **80** e **443**.
3. Entre por SSH e rode **uma linha** (o instalador pergunta a senha do
   `/admin`; aperte Enter para gerar uma):

```bash
curl -fsSL https://raw.githubusercontent.com/vkalves/mepi/main/deploy/aws/install.sh -o /tmp/mepriv-install.sh && sudo bash /tmp/mepriv-install.sh
```

4. Copie os 3 valores de `/opt/mepriv/vercel-env.txt` (use `sudo cat`) para a
   Vercel e faça **Redeploy**.
5. Teste `/admin` com a senha definida no instalador, `/cortina` e um link
   `/g/...`.

O instalador leva de 5 a 10 minutos e é seguro rodar de novo: ele preserva os
segredos, os dados e a senha do administrador.

---

## 1. Criar a instância na AWS

No console da AWS, em **EC2 → Launch instance**:

| Campo | Valor |
| --- | --- |
| Name | `mepriv-db` |
| AMI | Ubuntu Server **24.04 LTS** (x86_64) |
| Instance type | `t3.micro` (1 GB RAM) |
| Key pair | crie e baixe uma chave `.pem` |
| Storage | 16 GiB `gp3` |
| Security group | SSH 22 (My IP), HTTP 80 (Anywhere), HTTPS 443 (Anywhere) |

Não abra as portas `5432` (Postgres) nem `3000` (PostgREST). Elas ficam
fechadas; só o Caddy conversa com elas.

A região padrão `us-east-1` funciona bem porque as funções da Vercel rodam
normalmente em `iad1` (mesma costa). Se o projeto estiver configurado para
`gru1` (São Paulo), use `sa-east-1`.

Depois de criar:

1. Em **Elastic IPs**, clique em **Allocate Elastic IP address**.
2. Associe o IP à instância `mepriv-db`.

O IP elástico é importante: sem ele, o IP público muda quando a instância é
parada e o endereço `db.<ip>.sslip.io` deixa de funcionar.

> **Custo:** o IP público da AWS passou a ser cobrado separadamente
> (aproximadamente US$ 3,60/mês). O `t3.micro` pode estar coberto pelo free
> tier ou pelos créditos da sua conta. Confira o painel **Billing** e crie um
> alerta em **AWS Budgets** (por exemplo, US$ 5). Se você parar a instância, o
> site fica sem banco; mantenha-a ligada.

## 2. Entrar na instância

No seu computador:

```bash
ssh -i caminho/para/sua-chave.pem ubuntu@IP_ELASTICO
```

Se aparecer aviso de permissão da chave no Windows, use o PowerShell:

```powershell
icacls "caminho\para\sua-chave.pem" /inheritance:r /grant:r "$($env:USERNAME):(R)"
```

## 3. Rodar o instalador

Na instância:

```bash
curl -fsSL https://raw.githubusercontent.com/vkalves/mepi/main/deploy/aws/install.sh -o /tmp/mepriv-install.sh && sudo bash /tmp/mepriv-install.sh
```

Sem domínio próprio, ele detecta o IP público e usa:

```text
https://db.IP_ELASTICO.sslip.io
```

O `sslip.io` é um DNS público que resolve `db.203.0.113.10.sslip.io` para
`203.0.113.10`. Não precisa criar conta nem configurar DNS.

No fim da primeira instalação, o instalador mostra:

```text
Host:  https://db.IP.sslip.io
Chave: eyJ...
Salt:  ...
Usuario do /admin: valdickalves19@gmail.com
Senha do /admin:  ...
```

e grava tudo em `/opt/mepriv/vercel-env.txt`.

Logo no começo ele pergunta a senha do administrador principal. Digite a que
você quer usar ou aperte **Enter** para gerar uma senha aleatória. Se gerar, ela
aparece na hora e no resumo final — anote, porque não fica salva no servidor.
Rodar o instalador de novo **não** altera essa senha.

Se o HTTPS público ainda não responder na primeira execução, espere um ou dois
minutos e rode:

```bash
cd /opt/mepriv
sudo ./verify.sh
```

## 4. Atualizar a Vercel

Na instância, veja os valores com:

```bash
sudo cat /opt/mepriv/vercel-env.txt
```

No projeto da Vercel, em **Settings → Environment Variables**, altere:

| Variável | Valor |
| --- | --- |
| `SUPABASE_URL` | `https://db.IP.sslip.io` (sem `/rest/v1`, sem barra no fim) |
| `SUPABASE_PUBLISHABLE_KEY` | a chave `eyJ...` do arquivo |
| `CORTINA_IP_SALT` | o salt do arquivo |

> Os nomes continuam `SUPABASE_*` porque o código do site já lê essas
> variáveis. Não é mais o Supabase; o valor agora aponta para o banco na AWS.

Se existirem `SUPABASE_ANON_KEY` ou `SUPABASE_SERVICE_ROLE_KEY` antigas, pode
removê-las para evitar confusão. A `SUPABASE_PUBLISHABLE_KEY` tem prioridade.

Depois vá em **Deployments → Redeploy** (não basta salvar as variáveis).

Mantenha os valores antigos do Supabase guardados por alguns dias. Se algo der
errado, basta voltar essas variáveis e fazer outro Redeploy.

## 5. Testar

Com o Redeploy concluído:

1. Abra `https://www.mepriv.com/admin` e entre com o usuário
   `valdickalves19@gmail.com` e a senha que você definiu no instalador (ou a
   senha gerada que apareceu no final). Essa conta já é criada como
   administradora principal.
2. Abra `https://www.mepriv.com/cortina`, crie um link de teste.
3. Abra o link `/g/...` e confirme o redirecionamento.
4. Confira também `/`, `/biancay` e `/biancarossi`.

### Esqueci a senha do administrador

Redefina no banco novo (troque `NOVA_SENHA`):

```bash
cd /opt/mepriv
sudo docker compose exec -T db psql -U postgres -d postgres -c \
  "update public.admin_users set password_hash = extensions.crypt('NOVA_SENHA', extensions.gen_salt('bf', 10)) where username = 'valdickalves19@gmail.com';"
```

As demais contas do `/admin` podem ser recriadas e aprovadas pelo painel. As
sessões antigas do Supabase não são migradas.

## Domínio próprio (opcional)

Em vez de `db.IP.sslip.io`, você pode usar `db.mepriv.com`:

1. No DNS do domínio, crie um registro **A**:
   `db` → `IP_ELASTICO`.
2. Espere a propagação (`nslookup db.mepriv.com`).
3. Se usar Cloudflare, deixe o registro como **DNS only** (nuvem cinza). O
   proxy laranja impede o Caddy de obter o certificado.
4. Rode o instalador com o domínio:

```bash
curl -fsSL https://raw.githubusercontent.com/vkalves/mepi/main/deploy/aws/install.sh -o /tmp/mepriv-install.sh && sudo bash /tmp/mepriv-install.sh --host db.mepriv.com --email seu@email.com
```

5. Na Vercel, troque `SUPABASE_URL` para `https://db.mepriv.com` e faça
   Redeploy.

Rodar o instalador de novo com `--host` preserva os segredos e os dados; só
atualiza o domínio e o certificado.

## Backup e restauração

O instalador agenda um backup diário às **03:17 UTC** em
`/opt/mepriv/backups`. Os últimos 14 dias são mantidos. Os arquivos pertencem
ao usuário `ubuntu` (configurável em `BACKUP_OWNER` no `.env`), então o `scp`
funciona sem `sudo`.

Backup manual:

```bash
cd /opt/mepriv
sudo ./backup.sh
sudo ls -lh backups
```

Baixar os backups para o seu computador:

```bash
scp -i caminho/para/sua-chave.pem ubuntu@IP_ELASTICO:/opt/mepriv/backups/*.sql.gz .
```

Restaurar um backup (operação avançada):

```bash
cd /opt/mepriv
sudo docker compose stop postgrest caddy
gunzip -c backups/mepriv-AAAAMMDD-HHMMSS.sql.gz | sudo docker compose exec -T db psql -v ON_ERROR_STOP=1 -U postgres -d postgres
sudo ./bootstrap.sh
sudo docker compose start
sudo ./verify.sh
```

Os arquivos `backups/env-*.txt` guardam o `.env` da época — necessários para
reutilizar a mesma chave anon após uma restauração. Guarde cópias fora da
instância também.

## Atualizar o banco ou o site

O código do site continua na Vercel. Para atualizar o banco, as funções SQL ou
as imagens Docker, rode a mesma linha do instalador novamente:

```bash
curl -fsSL https://raw.githubusercontent.com/vkalves/mepi/main/deploy/aws/install.sh -o /tmp/mepriv-install.sh && sudo bash /tmp/mepriv-install.sh
```

Ele baixa a versão atual da branch `main`, preserva `.env`, os dados e a senha
do `/admin`, reaplica `schema.sql` e `cortina.sql` (que são idempotentes) e
reinicia os containers.

## Logs e diagnóstico

```bash
cd /opt/mepriv
sudo docker compose ps
sudo docker compose logs -f --tail=100
sudo ./verify.sh --local
sudo ./verify.sh --public
```

Problemas comuns:

- **Certificado não sai / HTTPS não abre**: security group sem as portas 80 e
  443, DNS ainda não aponta para o IP, ou Cloudflare com proxy laranja ligado.
- **`verify.sh --local` falha**: veja `docker compose logs postgrest caddy`.
- **`verify.sh --public` falha mas o local funciona**: quase sempre é DNS ou
  firewall da AWS.
- **A instância reiniciou e o host mudou**: faltou o IP elástico. Associe um e
  rode o instalador com o novo `--host`; depois atualize a Vercel.
- **Pouca memória**: o instalador cria 2 GB de swap automaticamente. Confira
  com `free -h`.

## Segurança

- O Postgres e o PostgREST não são expostos à internet; somente o Caddy nas
  portas 80/443.
- A chave anon só executa as funções RPC. As tabelas têm `revoke` para `anon` e
  `authenticated`; o acesso é feito por funções `security definer`.
- O OpenAPI do PostgREST está desativado.
- O arquivo `/opt/mepriv/.env` fica com permissão `600` e contém os segredos.
- Os backups contêm hashes de senha e devem ser tratados como dados sensíveis.
- Mantenha o Ubuntu atualizado: `sudo apt update && sudo apt upgrade -y`
  ocasionalmente, e reinicie se o kernel for atualizado.

## Rollback para o Supabase

Enquanto a Vercel ainda tiver os valores antigos:

1. Volte `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY` para os valores do
   Supabase.
2. Faça Redeploy.
3. Os links criados somente no banco novo não existirão no Supabase; exporte
   ou recrie os necessários antes de voltar.

Depois de 24 a 48 horas de testes, você pode pausar ou excluir o projeto antigo
do Supabase.
