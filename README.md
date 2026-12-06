# MEPI

Site institucional do MEPI.

## Stack

- [Vite](https://vitejs.dev/)
- [React](https://react.dev/)
- [Tailwind CSS](https://tailwindcss.com/)
- Deploy automático na [Cloudflare Workers](https://workers.cloudflare.com/)

## Desenvolvimento

```bash
npm install
npm run dev
```

Abre em `http://localhost:5173`.

## Build

```bash
npm run build
npm run preview
```

## Deploy

Cada push na branch `main` dispara um deploy de produção na Cloudflare Workers (`npm run build` + `npx wrangler deploy`, configurado em `wrangler.jsonc` e `worker.mjs`).

## Painel Administrativo (`/admin`)

O painel administrativo fica disponível em `/admin` (`https://mepriv.com/admin`), com cadastro por usuário e senha (com confirmação de senha, sem confirmação por e-mail) e liberação de acesso mediante aprovação exclusiva do administrador principal.

### Configuração do Supabase na Cloudflare

1. No projeto Supabase, abra o **SQL Editor** e execute o arquivo `supabase/schema.sql`.
2. Para ativar o Cortina, execute também `supabase/cortina.sql` no mesmo projeto.
3. Nas variáveis e segredos do Worker na Cloudflare (**Configurações → Variáveis e Segredos**), adicione:
   - `SUPABASE_URL`
   - `SUPABASE_PUBLISHABLE_KEY` (ou `SUPABASE_ANON_KEY`)
   - `CORTINA_IP_SALT` (string aleatória longa; usada para o hash do IP)
   - `CORTINA_TIMEZONE` (opcional, padrão `America/Sao_Paulo`)
   - `PUBLIC_BASE_URL` (opcional; em produção use `https://www.mepriv.com`)
4. Faça um novo deploy para ativar a sincronização de contas e aprovações em produção.

## Banco próprio na AWS (opcional)

Se a cota do Supabase acabar, o projeto pode usar um Postgres próprio em uma
instância Ubuntu na AWS. O site, o painel e os links continuam iguais; apenas
`SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY` apontam para o novo banco.

O instalador e o passo a passo completo estão em
[`deploy/aws/README.md`](deploy/aws/README.md). Resumo:

1. Crie uma instância Ubuntu 24.04 (`t3.micro`), libere as portas 22/80/443 e
   associe um IP elástico.
2. Rode o instalador de uma linha mostrado no guia. Ele pergunta a senha do
   `/admin` (aperte Enter para gerar uma).
3. Copie os valores de `/opt/mepriv/vercel-env.txt` para as variáveis do Worker na Cloudflare e faça
   Redeploy.

O link público do Instagram continua sendo
`https://www.mepriv.com/g/SEU-LINK`.

## Cortina (encurtador em mepriv.com)

O Cortina roda no mesmo Worker da Cloudflare e no mesmo banco do painel (Supabase ou
AWS):

- `https://www.mepriv.com/g/:slug` — link curto com redirect 302, pixel ou deep link;
- `https://www.mepriv.com/cortina` — painel de links, rotas e estatísticas.

### Ativação

1. Execute `supabase/cortina.sql` no SQL Editor do mesmo projeto Supabase. No
   banco próprio da AWS, o instalador já aplica esse arquivo.
2. Na Cloudflare, configure `CORTINA_IP_SALT` e, se quiser, `CORTINA_TIMEZONE` e
   `PUBLIC_BASE_URL=https://www.mepriv.com`.
3. Faça o deploy e abra `/cortina`. O login é o mesmo do painel `/admin`
   (cookie `mepriv_admin_session`); não há senha separada.

### Como funciona

- O visitante abre `/g/:slug`; o Worker lê país (`cf-ipcountry`),
  dispositivo e user agent.
- A função chama `cortina_resolve` no banco, que escolhe a rota, registra o
  clique e devolve o destino.
- O servidor responde `302 Location: <destino>`; o destino não aparece no HTML.
- Crawlers recebem a URL de decoy quando o link tem decoy configurado.
- O painel usa apenas RPCs `cortina_admin_*`; as tabelas não são expostas ao
  cliente e o token da sessão admin é validado em cada operação.

### Observações

- Se você já tiver aplicado a versão antiga do Cortina (repo `mer`) nesse mesmo
  Supabase, remova as tabelas `cortina_clicks`, `cortina_targets` e
  `cortina_links` antes de executar `supabase/cortina.sql`, pois esta versão usa
  `admin_users` em vez de `auth.users`.
- Cliques de bots são registrados separadamente e não entram nos totais humanos.
- `PUBLIC_BASE_URL` deve apontar para o host canônico (`https://www.mepriv.com`)
  para os links copiados saírem sem um redirecionamento extra.

