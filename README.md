# MEPI

Site institucional do MEPI.

## Stack

- [Vite](https://vitejs.dev/)
- [React](https://react.dev/)
- [Tailwind CSS](https://tailwindcss.com/)
- Deploy automático na [Vercel](https://vercel.com/)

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

Cada push na branch `main` dispara um deploy de produção na Vercel.

## Painel Administrativo (`/admin`)

O painel administrativo fica disponível em `/admin` (`https://mepriv.com/admin`), com cadastro por usuário e senha (com confirmação de senha, sem confirmação por e-mail) e liberação de acesso mediante aprovação exclusiva do administrador principal.

### Configuração do Supabase na Vercel

1. No projeto Supabase, abra o **SQL Editor** e execute o arquivo `supabase/schema.sql`.
2. Nas variáveis de ambiente do projeto na Vercel, adicione:
   - `SUPABASE_URL`
   - `SUPABASE_PUBLISHABLE_KEY` (ou `SUPABASE_ANON_KEY`)
3. Faça um novo deploy para ativar a sincronização de contas e aprovações em produção.
