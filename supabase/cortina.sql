-- Cortina link shortener for mepriv.com.
-- Run this after supabase/schema.sql in the same Supabase project.
-- Public redirects use cortina_resolve (no login). Admin operations use the
-- existing admin_sessions token (cookie mepriv_admin_session) through RPCs.

create table if not exists public.cortina_links (
  id uuid primary key default gen_random_uuid(),
  admin_user_id uuid not null references public.admin_users(id) on delete cascade,
  slug text not null unique,
  title text not null default '',
  status boolean not null default true,
  mode text not null default 'redirect',
  default_url text not null,
  fallback_url text not null default '',
  safe_url text not null default '',
  decoy_bots boolean not null default true,
  pixels text not null default '',
  og_title text not null default '',
  og_description text not null default '',
  og_image text not null default '',
  clicks bigint not null default 0,
  bot_clicks bigint not null default 0,
  last_click_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cortina_links_slug_format check (slug ~ '^[a-z0-9_-]{2,64}$'),
  constraint cortina_links_mode_check check (mode in ('redirect', 'pixel', 'deeplink')),
  constraint cortina_links_default_url_check check (default_url ~* '^(https?://|tg://)'),
  constraint cortina_links_fallback_url_check check (fallback_url = '' or fallback_url ~* '^https?://'),
  constraint cortina_links_safe_url_check check (safe_url = '' or safe_url ~* '^https?://'),
  constraint cortina_links_og_image_check check (og_image = '' or og_image ~* '^https?://')
);

create index if not exists cortina_links_admin_created_idx
  on public.cortina_links (admin_user_id, created_at desc);

create table if not exists public.cortina_targets (
  id uuid primary key default gen_random_uuid(),
  link_id uuid not null references public.cortina_links(id) on delete cascade,
  url text not null,
  fallback text not null default '',
  weight integer not null default 100,
  countries text not null default '',
  devices text not null default '',
  created_at timestamptz not null default now(),
  constraint cortina_targets_url_check check (url ~* '^(https?://|tg://)'),
  constraint cortina_targets_fallback_check check (fallback = '' or fallback ~* '^https?://'),
  constraint cortina_targets_weight_check check (weight between 1 and 1000)
);

create index if not exists cortina_targets_link_idx on public.cortina_targets (link_id);

create table if not exists public.cortina_clicks (
  id bigint generated always as identity primary key,
  link_id uuid not null references public.cortina_links(id) on delete cascade,
  target_id uuid references public.cortina_targets(id) on delete set null,
  created_at timestamptz not null default now(),
  ip_hash text not null default '',
  country text not null default '',
  device text not null default '',
  os text not null default '',
  browser text not null default '',
  referrer text not null default '',
  is_bot boolean not null default false,
  user_agent text not null default ''
);

create index if not exists cortina_clicks_link_created_idx
  on public.cortina_clicks (link_id, created_at desc);
create index if not exists cortina_clicks_created_idx
  on public.cortina_clicks (created_at desc);

alter table public.cortina_links enable row level security;
alter table public.cortina_targets enable row level security;
alter table public.cortina_clicks enable row level security;

revoke all on table public.cortina_links from public, anon, authenticated;
revoke all on table public.cortina_targets from public, anon, authenticated;
revoke all on table public.cortina_clicks from public, anon, authenticated;

grant all on table public.cortina_links to service_role;
grant all on table public.cortina_targets to service_role;
grant all on table public.cortina_clicks to service_role;

-- Returns the admin user id for a valid, unexpired session token.
create or replace function public.cortina_admin_user(p_token text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select nullif(public.admin_get_session(p_token)->'user'->>'id', '')::uuid;
$$;

revoke all on function public.cortina_admin_user(text) from public, anon, authenticated;

-- Public resolver. Chooses a target, logs the click and returns only what the
-- redirect renderer needs. Anonymous callers never read the tables directly.
create or replace function public.cortina_resolve(
  p_slug text,
  p_country text default '',
  p_device text default '',
  p_is_bot boolean default false,
  p_ip_hash text default '',
  p_os text default '',
  p_browser text default '',
  p_referrer text default '',
  p_user_agent text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_link public.cortina_links%rowtype;
  v_target public.cortina_targets%rowtype;
  v_slug text := lower(trim(coalesce(p_slug, '')));
  v_country text := upper(left(trim(coalesce(p_country, '')), 2));
  v_device text := lower(left(trim(coalesce(p_device, '')), 16));
  v_is_bot boolean := coalesce(p_is_bot, false);
  v_url text;
  v_decoy boolean := false;
begin
  if v_slug = '' then
    return null;
  end if;

  select * into v_link
  from public.cortina_links
  where slug = v_slug and status = true
  limit 1;

  if not found then
    return null;
  end if;

  v_decoy := v_link.decoy_bots and v_link.safe_url <> '' and v_is_bot;

  if not v_decoy then
    select t.* into v_target
    from public.cortina_targets t
    where t.link_id = v_link.id
      and (t.countries = '' or v_country = any(string_to_array(t.countries, ',')))
      and (t.devices = '' or v_device = any(string_to_array(t.devices, ',')))
    order by -ln(1 - random()) / greatest(t.weight, 1)
    limit 1;
  end if;

  if v_decoy then
    v_url := v_link.safe_url;
  elsif v_target.id is not null then
    v_url := v_target.url;
  else
    v_url := v_link.default_url;
  end if;

  insert into public.cortina_clicks (
    link_id, target_id, ip_hash, country, device, os, browser, referrer, is_bot, user_agent
  ) values (
    v_link.id,
    case when v_decoy then null else v_target.id end,
    left(coalesce(p_ip_hash, ''), 64),
    v_country,
    left(v_device, 16),
    left(coalesce(p_os, ''), 40),
    left(coalesce(p_browser, ''), 40),
    left(coalesce(p_referrer, ''), 255),
    v_is_bot,
    left(coalesce(p_user_agent, ''), 255)
  );

  update public.cortina_links
  set clicks = clicks + case when v_is_bot then 0 else 1 end,
      bot_clicks = bot_clicks + case when v_is_bot then 1 else 0 end,
      last_click_at = now()
  where id = v_link.id;

  return jsonb_build_object(
    'id', v_link.id,
    'slug', v_link.slug,
    'title', v_link.title,
    'mode', case when v_decoy then 'redirect' else v_link.mode end,
    'url', v_url,
    'fallback_url', case when v_decoy then '' else coalesce(nullif(v_target.fallback, ''), v_link.fallback_url) end,
    'decoy', v_decoy,
    'pixels', case when v_decoy then '' else v_link.pixels end,
    'og_title', v_link.og_title,
    'og_description', v_link.og_description,
    'og_image', v_link.og_image
  );
end;
$$;

revoke all on function public.cortina_resolve(text, text, text, boolean, text, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.cortina_resolve(text, text, text, boolean, text, text, text, text, text)
  to anon, authenticated, service_role;

-- List links owned by the session user.
create or replace function public.cortina_admin_list_links(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := public.cortina_admin_user(p_token);
begin
  if v_user is null then
    raise exception 'unauthorized' using errcode = '42501';
  end if;

  return coalesce((
    select jsonb_agg(to_jsonb(l) order by l.created_at desc)
    from (
      select l.*,
        (select count(*) from public.cortina_targets t where t.link_id = l.id) as targets_count
      from public.cortina_links l
      where l.admin_user_id = v_user
      order by l.created_at desc
      limit 300
    ) l
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.cortina_admin_list_links(text) from public, anon, authenticated;
grant execute on function public.cortina_admin_list_links(text) to anon, authenticated, service_role;

-- Read one owned link with its targets.
create or replace function public.cortina_admin_get_link(p_token text, p_link_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := public.cortina_admin_user(p_token);
  v_link public.cortina_links%rowtype;
begin
  if v_user is null then
    raise exception 'unauthorized' using errcode = '42501';
  end if;

  select * into v_link
  from public.cortina_links
  where id = p_link_id and admin_user_id = v_user;

  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  return jsonb_build_object(
    'link', to_jsonb(v_link),
    'targets', (
      select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at), '[]'::jsonb)
      from public.cortina_targets t
      where t.link_id = v_link.id
    )
  );
end;
$$;

revoke all on function public.cortina_admin_get_link(text, uuid) from public, anon, authenticated;
grant execute on function public.cortina_admin_get_link(text, uuid) to anon, authenticated, service_role;

-- Create (p_link_id null) or update an owned link and replace its targets.
create or replace function public.cortina_admin_save_link(
  p_token text,
  p_link_id uuid,
  p_fields jsonb,
  p_targets jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := public.cortina_admin_user(p_token);
  v_link public.cortina_links%rowtype;
  v_slug text;
  v_title text;
  v_mode text;
  v_default_url text;
  v_fallback_url text;
  v_safe_url text;
  v_status boolean;
  v_decoy boolean;
  v_pixels text;
  v_og_title text;
  v_og_description text;
  v_og_image text;
  v_targets jsonb := coalesce(p_targets, '[]'::jsonb);
  v_target jsonb;
  v_url text;
  v_target_fallback text;
  v_weight integer;
  v_countries text;
  v_devices text;
begin
  if v_user is null then
    raise exception 'unauthorized' using errcode = '42501';
  end if;

  if jsonb_typeof(p_fields) <> 'object' then
    raise exception 'invalid_fields' using errcode = '22023';
  end if;
  if jsonb_typeof(v_targets) <> 'array' or jsonb_array_length(v_targets) > 20 then
    raise exception 'invalid_targets' using errcode = '22023';
  end if;

  v_slug := lower(btrim(coalesce(p_fields->>'slug', '')));
  if v_slug !~ '^[a-z0-9_-]{2,64}$' then
    raise exception 'invalid_slug' using errcode = '22023';
  end if;

  v_title := left(btrim(coalesce(p_fields->>'title', '')), 120);
  v_mode := lower(coalesce(p_fields->>'mode', 'redirect'));
  if v_mode not in ('redirect', 'pixel', 'deeplink') then
    raise exception 'invalid_mode' using errcode = '22023';
  end if;

  v_default_url := btrim(coalesce(p_fields->>'default_url', ''));
  if v_default_url !~* '^(https?://|tg://)' then
    raise exception 'invalid_url' using errcode = '22023';
  end if;

  v_fallback_url := btrim(coalesce(p_fields->>'fallback_url', ''));
  if v_fallback_url <> '' and v_fallback_url !~* '^https?://' then
    raise exception 'invalid_url' using errcode = '22023';
  end if;

  v_safe_url := btrim(coalesce(p_fields->>'safe_url', ''));
  if v_safe_url <> '' and v_safe_url !~* '^https?://' then
    raise exception 'invalid_url' using errcode = '22023';
  end if;

  v_og_image := btrim(coalesce(p_fields->>'og_image', ''));
  if v_og_image <> '' and v_og_image !~* '^https?://' then
    raise exception 'invalid_url' using errcode = '22023';
  end if;

  v_status := coalesce((p_fields->>'status')::boolean, true);
  v_decoy := coalesce((p_fields->>'decoy_bots')::boolean, true);
  v_pixels := left(coalesce(p_fields->>'pixels', ''), 20000);
  v_og_title := left(btrim(coalesce(p_fields->>'og_title', '')), 120);
  v_og_description := left(btrim(coalesce(p_fields->>'og_description', '')), 300);

  if p_link_id is null then
    insert into public.cortina_links (
      admin_user_id, slug, title, status, mode, default_url, fallback_url, safe_url,
      decoy_bots, pixels, og_title, og_description, og_image
    ) values (
      v_user, v_slug, v_title, v_status, v_mode, v_default_url, v_fallback_url, v_safe_url,
      v_decoy, v_pixels, v_og_title, v_og_description, v_og_image
    ) returning * into v_link;
  else
    update public.cortina_links
    set slug = v_slug,
        title = v_title,
        status = v_status,
        mode = v_mode,
        default_url = v_default_url,
        fallback_url = v_fallback_url,
        safe_url = v_safe_url,
        decoy_bots = v_decoy,
        pixels = v_pixels,
        og_title = v_og_title,
        og_description = v_og_description,
        og_image = v_og_image,
        updated_at = now()
    where id = p_link_id and admin_user_id = v_user
    returning * into v_link;

    if not found then
      raise exception 'not_found' using errcode = 'P0002';
    end if;

    delete from public.cortina_targets where link_id = v_link.id;
  end if;

  for v_target in select value from jsonb_array_elements(v_targets) loop
    v_url := btrim(coalesce(v_target->>'url', ''));
    if v_url !~* '^(https?://|tg://)' then
      raise exception 'invalid_target' using errcode = '22023';
    end if;

    v_target_fallback := btrim(coalesce(v_target->>'fallback', ''));
    if v_target_fallback <> '' and v_target_fallback !~* '^https?://' then
      raise exception 'invalid_target' using errcode = '22023';
    end if;

    v_weight := greatest(1, least(1000, coalesce((v_target->>'weight')::integer, 100)));
    v_countries := upper(regexp_replace(coalesce(v_target->>'countries', ''), '\s+', '', 'g'));
    if v_countries <> '' and v_countries !~ '^[A-Z]{2}(,[A-Z]{2})*$' then
      raise exception 'invalid_target' using errcode = '22023';
    end if;

    v_devices := lower(regexp_replace(coalesce(v_target->>'devices', ''), '\s+', '', 'g'));
    if v_devices <> '' and v_devices !~ '^(mobile|desktop|tablet)(,(mobile|desktop|tablet))*$' then
      raise exception 'invalid_target' using errcode = '22023';
    end if;

    insert into public.cortina_targets (link_id, url, fallback, weight, countries, devices)
    values (v_link.id, v_url, v_target_fallback, v_weight, v_countries, v_devices);
  end loop;

  return jsonb_build_object(
    'link', to_jsonb(v_link),
    'targets', (
      select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at), '[]'::jsonb)
      from public.cortina_targets t
      where t.link_id = v_link.id
    )
  );
end;
$$;

revoke all on function public.cortina_admin_save_link(text, uuid, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.cortina_admin_save_link(text, uuid, jsonb, jsonb) to anon, authenticated, service_role;

create or replace function public.cortina_admin_toggle_link(p_token text, p_link_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := public.cortina_admin_user(p_token);
  v_link public.cortina_links%rowtype;
begin
  if v_user is null then
    raise exception 'unauthorized' using errcode = '42501';
  end if;

  update public.cortina_links
  set status = not status, updated_at = now()
  where id = p_link_id and admin_user_id = v_user
  returning * into v_link;

  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  return jsonb_build_object('link', to_jsonb(v_link));
end;
$$;

revoke all on function public.cortina_admin_toggle_link(text, uuid) from public, anon, authenticated;
grant execute on function public.cortina_admin_toggle_link(text, uuid) to anon, authenticated, service_role;

create or replace function public.cortina_admin_delete_link(p_token text, p_link_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := public.cortina_admin_user(p_token);
begin
  if v_user is null then
    raise exception 'unauthorized' using errcode = '42501';
  end if;

  delete from public.cortina_links
  where id = p_link_id and admin_user_id = v_user;

  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.cortina_admin_delete_link(text, uuid) from public, anon, authenticated;
grant execute on function public.cortina_admin_delete_link(text, uuid) to anon, authenticated, service_role;

-- Per-link stats for the session user.
create or replace function public.cortina_admin_stats(
  p_token text,
  p_link_id uuid,
  p_days integer default 30,
  p_timezone text default 'America/Sao_Paulo'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := public.cortina_admin_user(p_token);
  v_link public.cortina_links%rowtype;
  v_days integer := greatest(1, least(coalesce(p_days, 30), 365));
  v_tz text := coalesce(nullif(trim(p_timezone), ''), 'America/Sao_Paulo');
  v_today date;
begin
  if v_user is null then
    raise exception 'unauthorized' using errcode = '42501';
  end if;

  select * into v_link
  from public.cortina_links
  where id = p_link_id and admin_user_id = v_user;

  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  v_today := (now() at time zone v_tz)::date;

  return jsonb_build_object(
    'link', jsonb_build_object(
      'id', v_link.id,
      'slug', v_link.slug,
      'title', v_link.title,
      'mode', v_link.mode,
      'default_url', v_link.default_url,
      'status', v_link.status
    ),
    'total', (select count(*) from public.cortina_clicks c where c.link_id = v_link.id),
    'humans', (select count(*) from public.cortina_clicks c where c.link_id = v_link.id and not c.is_bot),
    'bots', (select count(*) from public.cortina_clicks c where c.link_id = v_link.id and c.is_bot),
    'unique_visitors', (
      select count(distinct c.ip_hash)
      from public.cortina_clicks c
      where c.link_id = v_link.id and not c.is_bot and c.ip_hash <> ''
    ),
    'daily', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'date', to_char(d.day, 'YYYY-MM-DD'),
            'count', coalesce(x.cnt, 0)
          ) order by d.day
        ),
        '[]'::jsonb
      )
      from generate_series(
        (v_today - (v_days - 1))::timestamp,
        v_today::timestamp,
        interval '1 day'
      ) as d(day)
      left join (
        select (c.created_at at time zone v_tz)::date as day, count(*) as cnt
        from public.cortina_clicks c
        where c.link_id = v_link.id and not c.is_bot
        group by 1
      ) x on x.day = d.day::date
    ),
    'countries', (
      select coalesce(
        jsonb_agg(jsonb_build_object('label', coalesce(q.label, ''), 'count', q.cnt) order by q.cnt desc),
        '[]'::jsonb
      )
      from (
        select nullif(c.country, '') as label, count(*) as cnt
        from public.cortina_clicks c
        where c.link_id = v_link.id and not c.is_bot
        group by 1
        order by 2 desc
        limit 12
      ) q
    ),
    'devices', (
      select coalesce(
        jsonb_agg(jsonb_build_object('label', coalesce(q.label, ''), 'count', q.cnt) order by q.cnt desc),
        '[]'::jsonb
      )
      from (
        select nullif(c.device, '') as label, count(*) as cnt
        from public.cortina_clicks c
        where c.link_id = v_link.id and not c.is_bot
        group by 1
        order by 2 desc
      ) q
    ),
    'browsers', (
      select coalesce(
        jsonb_agg(jsonb_build_object('label', coalesce(q.label, ''), 'count', q.cnt) order by q.cnt desc),
        '[]'::jsonb
      )
      from (
        select nullif(c.browser, '') as label, count(*) as cnt
        from public.cortina_clicks c
        where c.link_id = v_link.id and not c.is_bot
        group by 1
        order by 2 desc
        limit 10
      ) q
    ),
    'referrers', (
      select coalesce(
        jsonb_agg(jsonb_build_object('label', coalesce(q.label, ''), 'count', q.cnt) order by q.cnt desc),
        '[]'::jsonb
      )
      from (
        select nullif(c.referrer, '') as label, count(*) as cnt
        from public.cortina_clicks c
        where c.link_id = v_link.id and not c.is_bot
        group by 1
        order by 2 desc
        limit 10
      ) q
    ),
    'recent', (
      select coalesce(
        jsonb_agg(q.payload order by q.created_at desc),
        '[]'::jsonb
      )
      from (
        select jsonb_build_object(
          'created_at', c.created_at,
          'country', c.country,
          'device', c.device,
          'os', c.os,
          'browser', c.browser,
          'referrer', c.referrer,
          'is_bot', c.is_bot
        ) as payload,
        c.created_at
        from public.cortina_clicks c
        where c.link_id = v_link.id
        order by c.created_at desc
        limit 60
      ) q
    )
  );
end;
$$;

revoke all on function public.cortina_admin_stats(text, uuid, integer, text) from public, anon, authenticated;
grant execute on function public.cortina_admin_stats(text, uuid, integer, text) to anon, authenticated, service_role;

-- Dashboard payload for the session user.
create or replace function public.cortina_admin_dashboard(
  p_token text,
  p_days integer default 14,
  p_timezone text default 'America/Sao_Paulo'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := public.cortina_admin_user(p_token);
  v_days integer := greatest(1, least(coalesce(p_days, 14), 90));
  v_tz text := coalesce(nullif(trim(p_timezone), ''), 'America/Sao_Paulo');
  v_today date;
begin
  if v_user is null then
    raise exception 'unauthorized' using errcode = '42501';
  end if;

  v_today := (now() at time zone v_tz)::date;

  return jsonb_build_object(
    'links_total', (select count(*) from public.cortina_links l where l.admin_user_id = v_user),
    'links_active', (select count(*) from public.cortina_links l where l.admin_user_id = v_user and l.status),
    'clicks_total', (
      select count(*) from public.cortina_clicks c
      join public.cortina_links l on l.id = c.link_id
      where l.admin_user_id = v_user and not c.is_bot
    ),
    'bots_total', (
      select count(*) from public.cortina_clicks c
      join public.cortina_links l on l.id = c.link_id
      where l.admin_user_id = v_user and c.is_bot
    ),
    'clicks_today', (
      select count(*) from public.cortina_clicks c
      join public.cortina_links l on l.id = c.link_id
      where l.admin_user_id = v_user and not c.is_bot
        and (c.created_at at time zone v_tz)::date = v_today
    ),
    'clicks_week', (
      select count(*) from public.cortina_clicks c
      join public.cortina_links l on l.id = c.link_id
      where l.admin_user_id = v_user and not c.is_bot
        and (c.created_at at time zone v_tz)::date between v_today - 6 and v_today
    ),
    'daily', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'date', to_char(d.day, 'YYYY-MM-DD'),
            'count', coalesce(x.cnt, 0)
          ) order by d.day
        ),
        '[]'::jsonb
      )
      from generate_series(
        (v_today - (v_days - 1))::timestamp,
        v_today::timestamp,
        interval '1 day'
      ) as d(day)
      left join (
        select (c.created_at at time zone v_tz)::date as day, count(*) as cnt
        from public.cortina_clicks c
        join public.cortina_links l on l.id = c.link_id
        where l.admin_user_id = v_user and not c.is_bot
        group by 1
      ) x on x.day = d.day::date
    ),
    'top', (
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'id', q.id,
            'slug', q.slug,
            'title', q.title,
            'status', q.status,
            'clicks', q.clicks,
            'bot_clicks', q.bot_clicks
          ) order by q.clicks desc, q.created_at desc
        ),
        '[]'::jsonb
      )
      from (
        select l.id, l.slug, l.title, l.status, l.clicks, l.bot_clicks, l.created_at
        from public.cortina_links l
        where l.admin_user_id = v_user
        order by l.clicks desc, l.created_at desc
        limit 6
      ) q
    ),
    'recent', (
      select coalesce(
        jsonb_agg(q.payload order by q.created_at desc),
        '[]'::jsonb
      )
      from (
        select jsonb_build_object(
          'created_at', c.created_at,
          'slug', l.slug,
          'country', c.country,
          'device', c.device,
          'is_bot', c.is_bot
        ) as payload,
        c.created_at
        from public.cortina_clicks c
        join public.cortina_links l on l.id = c.link_id
        where l.admin_user_id = v_user
        order by c.created_at desc
        limit 12
      ) q
    )
  );
end;
$$;

revoke all on function public.cortina_admin_dashboard(text, integer, text) from public, anon, authenticated;
grant execute on function public.cortina_admin_dashboard(text, integer, text) to anon, authenticated, service_role;

-- Click rows for the CSV export.
create or replace function public.cortina_admin_export(p_token text, p_link_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := public.cortina_admin_user(p_token);
  v_link public.cortina_links%rowtype;
begin
  if v_user is null then
    raise exception 'unauthorized' using errcode = '42501';
  end if;

  select * into v_link
  from public.cortina_links
  where id = p_link_id and admin_user_id = v_user;

  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  return jsonb_build_object(
    'slug', v_link.slug,
    'clicks', (
      select coalesce(
        jsonb_agg(q.payload order by q.created_at desc),
        '[]'::jsonb
      )
      from (
        select jsonb_build_object(
          'created_at', c.created_at,
          'ip_hash', c.ip_hash,
          'country', c.country,
          'device', c.device,
          'os', c.os,
          'browser', c.browser,
          'referrer', c.referrer,
          'is_bot', c.is_bot,
          'user_agent', c.user_agent
        ) as payload,
        c.created_at
        from public.cortina_clicks c
        where c.link_id = v_link.id
        order by c.created_at desc
        limit 10000
      ) q
    )
  );
end;
$$;

revoke all on function public.cortina_admin_export(text, uuid) from public, anon, authenticated;
grant execute on function public.cortina_admin_export(text, uuid) to anon, authenticated, service_role;

notify pgrst, 'reload schema';
