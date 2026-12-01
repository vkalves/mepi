-- mepriv Admin Panel schema for Supabase
-- Execute this file once in the Supabase SQL Editor.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.admin_users (
  id uuid primary key default gen_random_uuid(),
  username text not null unique check (char_length(username) between 3 and 120),
  password_hash text not null,
  role text not null default 'member' check (role in ('super_admin', 'member')),
  status text not null default 'pending' check (status in ('pending', 'approved', 'blocked')),
  created_at timestamptz not null default now(),
  approved_at timestamptz,
  last_login_at timestamptz
);

create index if not exists admin_users_status_created_idx
  on public.admin_users (status, created_at desc);

create table if not exists public.admin_sessions (
  token_hash text primary key,
  user_id uuid not null references public.admin_users(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists admin_sessions_user_id_idx
  on public.admin_sessions (user_id);

create table if not exists public.admin_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;
alter table public.admin_sessions enable row level security;
alter table public.admin_settings enable row level security;

revoke all on table public.admin_users from public, anon, authenticated;
revoke all on table public.admin_sessions from public, anon, authenticated;
revoke all on table public.admin_settings from public, anon, authenticated;

-- Seed principal admin account (salted iterative hash; automatically upgraded to bcrypt on first login)
insert into public.admin_users (username, password_hash, role, status, approved_at)
values (
  'valdickalves19@gmail.com',
  'sha256i$5000$e3a94c71b8205d6f149c028a7b3e6d51$4d5a9ac9ab4520b5dbc83ed37ac857357e7fa50869414797ef9825c7832fc568',
  'super_admin',
  'approved',
  now()
)
on conflict (username) do update
  set role = 'super_admin',
      status = 'approved',
      approved_at = coalesce(public.admin_users.approved_at, now());

insert into public.admin_settings (key, value)
values ('monthly_goal', '260000'::jsonb)
on conflict (key) do nothing;

create or replace function public.verify_admin_password(p_password text, p_stored text)
returns boolean
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_parts text[];
  v_rounds integer;
  v_salt text;
  v_expected text;
  v_buf bytea;
  i integer;
begin
  if p_password is null or p_stored is null then
    return false;
  end if;

  if p_stored like '$2%' then
    return crypt(p_password, p_stored) = p_stored;
  end if;

  if p_stored like 'sha256i$%' then
    v_parts := string_to_array(p_stored, '$');
    if array_length(v_parts, 1) <> 4 then
      return false;
    end if;
    v_rounds := v_parts[2]::integer;
    v_salt := v_parts[3];
    v_expected := v_parts[4];
    v_buf := digest(convert_to(v_salt || ':' || p_password, 'UTF8'), 'sha256');
    for i in 2..v_rounds loop
      v_buf := digest(v_buf, 'sha256');
    end loop;
    return encode(v_buf, 'hex') = v_expected;
  end if;

  return false;
end;
$$;

revoke all on function public.verify_admin_password(text, text) from public, anon, authenticated;

create or replace function public.admin_register(p_username text, p_password text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_username text := lower(btrim(coalesce(p_username, '')));
begin
  if char_length(v_username) < 3 or char_length(v_username) > 40 then
    return jsonb_build_object('ok', false, 'code', 'INVALID_USERNAME', 'error', 'Escolha um nome de usuário entre 3 e 40 caracteres.');
  end if;

  if v_username !~ '^[a-z0-9][a-z0-9._@-]*$' then
    return jsonb_build_object('ok', false, 'code', 'INVALID_USERNAME', 'error', 'Use apenas letras, números, ponto, hífen ou underline no usuário.');
  end if;

  if coalesce(char_length(p_password), 0) < 6 or coalesce(char_length(p_password), 0) > 128 then
    return jsonb_build_object('ok', false, 'code', 'INVALID_PASSWORD', 'error', 'A senha precisa ter pelo menos 6 caracteres.');
  end if;

  if exists (select 1 from public.admin_users where username = v_username) then
    return jsonb_build_object('ok', false, 'code', 'USERNAME_TAKEN', 'error', 'Este nome de usuário já está em uso. Escolha outro.');
  end if;

  insert into public.admin_users (username, password_hash, role, status)
  values (v_username, crypt(p_password, gen_salt('bf', 10)), 'member', 'pending');

  return jsonb_build_object(
    'ok', true,
    'username', v_username,
    'status', 'pending'
  );
end;
$$;

create or replace function public.admin_login(p_identifier text, p_password text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_identifier text := lower(btrim(coalesce(p_identifier, '')));
  v_user public.admin_users%rowtype;
  v_token text;
  v_token_hash text;
  v_goal integer;
begin
  select * into v_user
  from public.admin_users
  where username = v_identifier
  limit 1;

  if not found or not public.verify_admin_password(p_password, v_user.password_hash) then
    return jsonb_build_object('ok', false, 'code', 'INVALID_CREDENTIALS', 'error', 'Usuário ou senha incorretos.');
  end if;

  if v_user.password_hash like 'sha256i$%' then
    update public.admin_users
    set password_hash = crypt(p_password, gen_salt('bf', 10))
    where id = v_user.id;
  end if;

  if v_user.status = 'pending' then
    return jsonb_build_object(
      'ok', false,
      'code', 'PENDING_APPROVAL',
      'username', v_user.username,
      'error', 'Sua conta ainda aguarda liberação do administrador principal (valdickalves19@gmail.com).'
    );
  end if;

  if v_user.status <> 'approved' then
    return jsonb_build_object(
      'ok', false,
      'code', 'BLOCKED',
      'error', 'O acesso desta conta não foi autorizado pelo administrador principal.'
    );
  end if;

  delete from public.admin_sessions where expires_at < now();

  v_token := encode(gen_random_bytes(32), 'hex');
  v_token_hash := encode(digest(convert_to(v_token, 'UTF8'), 'sha256'), 'hex');

  insert into public.admin_sessions (token_hash, user_id, expires_at)
  values (v_token_hash, v_user.id, now() + interval '30 days');

  update public.admin_users
  set last_login_at = now()
  where id = v_user.id
  returning * into v_user;

  select coalesce((value #>> '{}')::integer, 260000) into v_goal
  from public.admin_settings
  where key = 'monthly_goal';

  return jsonb_build_object(
    'ok', true,
    'token', v_token,
    'goal', coalesce(v_goal, 260000),
    'user', jsonb_build_object(
      'id', v_user.id,
      'username', v_user.username,
      'role', v_user.role,
      'status', v_user.status,
      'createdAt', v_user.created_at,
      'approvedAt', v_user.approved_at,
      'lastLoginAt', v_user.last_login_at
    )
  );
end;
$$;

create or replace function public.admin_get_session(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_token_hash text;
  v_user public.admin_users%rowtype;
  v_goal integer;
begin
  if coalesce(btrim(p_token), '') = '' then
    return jsonb_build_object('user', null);
  end if;

  v_token_hash := encode(digest(convert_to(btrim(p_token), 'UTF8'), 'sha256'), 'hex');

  select u.* into v_user
  from public.admin_sessions s
  join public.admin_users u on u.id = s.user_id
  where s.token_hash = v_token_hash
    and s.expires_at > now()
    and u.status = 'approved'
  limit 1;

  if not found then
    return jsonb_build_object('user', null);
  end if;

  select coalesce((value #>> '{}')::integer, 260000) into v_goal
  from public.admin_settings
  where key = 'monthly_goal';

  return jsonb_build_object(
    'goal', coalesce(v_goal, 260000),
    'user', jsonb_build_object(
      'id', v_user.id,
      'username', v_user.username,
      'role', v_user.role,
      'status', v_user.status,
      'createdAt', v_user.created_at,
      'approvedAt', v_user.approved_at,
      'lastLoginAt', v_user.last_login_at
    )
  );
end;
$$;

create or replace function public.admin_logout(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_token_hash text;
begin
  if coalesce(btrim(p_token), '') <> '' then
    v_token_hash := encode(digest(convert_to(btrim(p_token), 'UTF8'), 'sha256'), 'hex');
    delete from public.admin_sessions where token_hash = v_token_hash;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.admin_list_users(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_token_hash text;
  v_caller public.admin_users%rowtype;
  v_users jsonb;
begin
  v_token_hash := encode(digest(convert_to(coalesce(btrim(p_token), ''), 'UTF8'), 'sha256'), 'hex');

  select u.* into v_caller
  from public.admin_sessions s
  join public.admin_users u on u.id = s.user_id
  where s.token_hash = v_token_hash
    and s.expires_at > now()
    and u.status = 'approved'
    and u.role = 'super_admin'
  limit 1;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'FORBIDDEN', 'error', 'Apenas o administrador principal pode gerenciar acessos.');
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', u.id,
        'username', u.username,
        'role', u.role,
        'status', u.status,
        'createdAt', u.created_at,
        'approvedAt', u.approved_at,
        'lastLoginAt', u.last_login_at
      )
      order by
        case u.status when 'pending' then 0 when 'approved' then 1 else 2 end,
        case u.role when 'super_admin' then 0 else 1 end,
        u.created_at desc
    ),
    '[]'::jsonb
  ) into v_users
  from public.admin_users u;

  return jsonb_build_object('ok', true, 'users', v_users);
end;
$$;

create or replace function public.admin_set_user_status(p_token text, p_user_id uuid, p_status text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_token_hash text;
  v_caller public.admin_users%rowtype;
  v_target public.admin_users%rowtype;
begin
  if p_status not in ('pending', 'approved', 'blocked') then
    return jsonb_build_object('ok', false, 'code', 'INVALID_STATUS', 'error', 'Status de acesso inválido.');
  end if;

  v_token_hash := encode(digest(convert_to(coalesce(btrim(p_token), ''), 'UTF8'), 'sha256'), 'hex');

  select u.* into v_caller
  from public.admin_sessions s
  join public.admin_users u on u.id = s.user_id
  where s.token_hash = v_token_hash
    and s.expires_at > now()
    and u.status = 'approved'
    and u.role = 'super_admin'
  limit 1;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'FORBIDDEN', 'error', 'Apenas o administrador principal pode aprovar ou bloquear contas.');
  end if;

  select * into v_target from public.admin_users where id = p_user_id limit 1;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'error', 'Conta não encontrada.');
  end if;

  if v_target.role = 'super_admin' then
    return jsonb_build_object('ok', false, 'code', 'PROTECTED', 'error', 'A conta do administrador principal não pode ser bloqueada.');
  end if;

  update public.admin_users
  set status = p_status,
      approved_at = case when p_status = 'approved' then now() else approved_at end
  where id = p_user_id
  returning * into v_target;

  if p_status <> 'approved' then
    delete from public.admin_sessions where user_id = p_user_id;
  end if;

  return jsonb_build_object(
    'ok', true,
    'user', jsonb_build_object(
      'id', v_target.id,
      'username', v_target.username,
      'role', v_target.role,
      'status', v_target.status,
      'createdAt', v_target.created_at,
      'approvedAt', v_target.approved_at,
      'lastLoginAt', v_target.last_login_at
    )
  );
end;
$$;

create or replace function public.admin_delete_user(p_token text, p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_token_hash text;
  v_caller public.admin_users%rowtype;
  v_target public.admin_users%rowtype;
begin
  v_token_hash := encode(digest(convert_to(coalesce(btrim(p_token), ''), 'UTF8'), 'sha256'), 'hex');

  select u.* into v_caller
  from public.admin_sessions s
  join public.admin_users u on u.id = s.user_id
  where s.token_hash = v_token_hash
    and s.expires_at > now()
    and u.status = 'approved'
    and u.role = 'super_admin'
  limit 1;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'FORBIDDEN', 'error', 'Apenas o administrador principal pode remover contas.');
  end if;

  select * into v_target from public.admin_users where id = p_user_id limit 1;
  if not found then
    return jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'error', 'Conta não encontrada.');
  end if;

  if v_target.role = 'super_admin' then
    return jsonb_build_object('ok', false, 'code', 'PROTECTED', 'error', 'A conta do administrador principal não pode ser excluída.');
  end if;

  delete from public.admin_users where id = p_user_id;
  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.admin_set_goal(p_token text, p_amount integer)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_token_hash text;
  v_caller public.admin_users%rowtype;
begin
  if p_amount is null or p_amount < 50000 then
    return jsonb_build_object('ok', false, 'code', 'INVALID_GOAL', 'error', 'A meta mensal precisa ser de pelo menos R$ 50.000.');
  end if;

  v_token_hash := encode(digest(convert_to(coalesce(btrim(p_token), ''), 'UTF8'), 'sha256'), 'hex');

  select u.* into v_caller
  from public.admin_sessions s
  join public.admin_users u on u.id = s.user_id
  where s.token_hash = v_token_hash
    and s.expires_at > now()
    and u.status = 'approved'
  limit 1;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'UNAUTHORIZED', 'error', 'Sua sessão expirou. Entre novamente.');
  end if;

  insert into public.admin_settings (key, value, updated_at)
  values ('monthly_goal', to_jsonb(p_amount), now())
  on conflict (key) do update
    set value = excluded.value,
        updated_at = now();

  return jsonb_build_object('ok', true, 'goal', p_amount);
end;
$$;

revoke all on function public.admin_register(text, text) from public;
revoke all on function public.admin_login(text, text) from public;
revoke all on function public.admin_get_session(text) from public;
revoke all on function public.admin_logout(text) from public;
revoke all on function public.admin_list_users(text) from public;
revoke all on function public.admin_set_user_status(text, uuid, text) from public;
revoke all on function public.admin_delete_user(text, uuid) from public;
revoke all on function public.admin_set_goal(text, integer) from public;

grant execute on function public.admin_register(text, text) to anon, authenticated, service_role;
grant execute on function public.admin_login(text, text) to anon, authenticated, service_role;
grant execute on function public.admin_get_session(text) to anon, authenticated, service_role;
grant execute on function public.admin_logout(text) to anon, authenticated, service_role;
grant execute on function public.admin_list_users(text) to anon, authenticated, service_role;
grant execute on function public.admin_set_user_status(text, uuid, text) to anon, authenticated, service_role;
grant execute on function public.admin_delete_user(text, uuid) to anon, authenticated, service_role;
grant execute on function public.admin_set_goal(text, integer) to anon, authenticated, service_role;
