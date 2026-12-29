-- Обновление «КиноВечер» v3: общие списки с друзьями и удаление своего аккаунта.
-- Старые таблицы и записи не меняются. Файл можно выполнить повторно.

begin;

-- 1. Таблицы общих списков.
create table if not exists public.shared_lists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  constraint shared_lists_name_length check (char_length(btrim(name)) between 1 and 80)
);

create index if not exists shared_lists_owner_id_idx on public.shared_lists (owner_id);

-- Участники. Почту друг друга они не видят, только имя, которое каждый назвал сам.
create table if not exists public.shared_list_members (
  list_id uuid not null references public.shared_lists(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  display_name text not null,
  joined_at timestamptz not null default now(),
  primary key (list_id, user_id),
  constraint shared_list_members_name_length
    check (char_length(btrim(display_name)) between 1 and 40)
);

create index if not exists shared_list_members_user_id_idx
  on public.shared_list_members (user_id);

-- Приглашение лежит отдельно: его видит только владелец списка.
create table if not exists public.shared_list_invites (
  list_id uuid primary key references public.shared_lists(id) on delete cascade,
  token text not null unique,
  constraint shared_list_invites_token_format check (token ~ '^[a-f0-9]{32}$')
);

create table if not exists public.shared_list_items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.shared_lists(id) on delete cascade,
  added_by uuid default auth.uid() references auth.users(id) on delete set null,
  title text not null,
  kind text not null,
  release_year integer,
  tmdb_id integer,
  tmdb_poster text,
  watched boolean not null default false,
  created_at timestamptz not null default now(),
  constraint shared_list_items_title_length check (char_length(btrim(title)) between 1 and 150),
  constraint shared_list_items_kind_allowed check (kind in ('movie', 'series')),
  constraint shared_list_items_year_range check (release_year between 1888 and 2100),
  constraint shared_list_items_tmdb_id_positive check (tmdb_id >= 1),
  constraint shared_list_items_tmdb_poster_name
    check (char_length(tmdb_poster) <= 100 and tmdb_poster ~ '^/[A-Za-z0-9_-]+\.(jpg|png)$')
);

create unique index if not exists shared_list_items_unique_idx
  on public.shared_list_items (list_id, kind, lower(btrim(title)), coalesce(release_year, 0));
create index if not exists shared_list_items_added_by_idx
  on public.shared_list_items (added_by);

-- 2. Служебные функции. Схема private через API не видна.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- SECURITY DEFINER нужен, чтобы правило таблицы участников не вызывало само себя.
create or replace function private.is_list_member(p_list uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.shared_list_members m
    where m.list_id = p_list and m.user_id = (select auth.uid())
  );
$$;

create or replace function private.is_list_owner(p_list uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.shared_lists l
    where l.id = p_list and l.owner_id = (select auth.uid())
  );
$$;

revoke all on function private.is_list_member(uuid), private.is_list_owner(uuid) from public, anon;
grant execute on function private.is_list_member(uuid), private.is_list_owner(uuid) to authenticated;

-- Не больше 500 фильмов в списке.
create or replace function private.limit_list_items()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.shared_list_items i where i.list_id = new.list_id) >= 500 then
    raise exception 'list is full' using errcode = 'P0001', hint = 'LIST_FULL';
  end if;
  return new;
end;
$$;

-- Владелец убрал участника — старое приглашение больше не действует.
create or replace function private.drop_invite_after_kick()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if old.user_id is distinct from (select auth.uid()) then
    delete from public.shared_list_invites where list_id = old.list_id;
  end if;
  return old;
end;
$$;

revoke all on function private.limit_list_items(), private.drop_invite_after_kick()
  from public, anon, authenticated;

drop trigger if exists shared_list_items_limit on public.shared_list_items;
create trigger shared_list_items_limit
before insert on public.shared_list_items
for each row execute function private.limit_list_items();

drop trigger if exists shared_list_members_kick on public.shared_list_members;
create trigger shared_list_members_kick
after delete on public.shared_list_members
for each row execute function private.drop_invite_after_kick();

-- 3. Права и правила. Гость не получает ничего.
alter table public.shared_lists enable row level security;
alter table public.shared_list_members enable row level security;
alter table public.shared_list_invites enable row level security;
alter table public.shared_list_items enable row level security;

revoke all on table public.shared_lists, public.shared_list_members,
  public.shared_list_invites, public.shared_list_items from anon, authenticated;
grant select, delete on table public.shared_lists to authenticated;
grant update (name) on table public.shared_lists to authenticated;
grant select, delete on table public.shared_list_members to authenticated;
grant select, insert, delete on table public.shared_list_invites to authenticated;
grant select, delete on table public.shared_list_items to authenticated;
grant insert (list_id, title, kind, release_year, tmdb_id, tmdb_poster)
  on table public.shared_list_items to authenticated;
grant update (watched) on table public.shared_list_items to authenticated;

drop policy if exists "shared_lists select member" on public.shared_lists;
create policy "shared_lists select member"
on public.shared_lists for select to authenticated
using ((select private.is_list_member(id)));

drop policy if exists "shared_lists update own" on public.shared_lists;
create policy "shared_lists update own"
on public.shared_lists for update to authenticated
using ((select auth.uid()) = owner_id)
with check ((select auth.uid()) = owner_id);

drop policy if exists "shared_lists delete own" on public.shared_lists;
create policy "shared_lists delete own"
on public.shared_lists for delete to authenticated
using ((select auth.uid()) = owner_id);

drop policy if exists "shared_list_members select member" on public.shared_list_members;
create policy "shared_list_members select member"
on public.shared_list_members for select to authenticated
using ((select private.is_list_member(list_id)));

-- Гость списка может выйти сам, владелец — убрать другого. Себя владелец не убирает.
drop policy if exists "shared_list_members leave or kick" on public.shared_list_members;
create policy "shared_list_members leave or kick"
on public.shared_list_members for delete to authenticated
using (((select auth.uid()) = user_id) <> (select private.is_list_owner(list_id)));

drop policy if exists "shared_list_invites owner select" on public.shared_list_invites;
create policy "shared_list_invites owner select"
on public.shared_list_invites for select to authenticated
using ((select private.is_list_owner(list_id)));

drop policy if exists "shared_list_invites owner insert" on public.shared_list_invites;
create policy "shared_list_invites owner insert"
on public.shared_list_invites for insert to authenticated
with check ((select private.is_list_owner(list_id)));

drop policy if exists "shared_list_invites owner delete" on public.shared_list_invites;
create policy "shared_list_invites owner delete"
on public.shared_list_invites for delete to authenticated
using ((select private.is_list_owner(list_id)));

drop policy if exists "shared_list_items select member" on public.shared_list_items;
create policy "shared_list_items select member"
on public.shared_list_items for select to authenticated
using ((select private.is_list_member(list_id)));

drop policy if exists "shared_list_items insert member" on public.shared_list_items;
create policy "shared_list_items insert member"
on public.shared_list_items for insert to authenticated
with check ((select private.is_list_member(list_id)) and added_by = (select auth.uid()));

drop policy if exists "shared_list_items update member" on public.shared_list_items;
create policy "shared_list_items update member"
on public.shared_list_items for update to authenticated
using ((select private.is_list_member(list_id)))
with check ((select private.is_list_member(list_id)));

drop policy if exists "shared_list_items delete member" on public.shared_list_items;
create policy "shared_list_items delete member"
on public.shared_list_items for delete to authenticated
using ((select private.is_list_member(list_id)));

-- 4. Создание списка: сразу и список, и владелец-участник.
create or replace function public.create_shared_list(p_name text, p_display_name text)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_id uuid;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if (select count(*) from public.shared_lists where owner_id = v_user) >= 30 then
    raise exception 'too many lists' using errcode = 'P0001', hint = 'TOO_MANY_LISTS';
  end if;
  insert into public.shared_lists (owner_id, name)
  values (v_user, btrim(p_name)) returning id into v_id;
  insert into public.shared_list_members (list_id, user_id, display_name)
  values (v_id, v_user, btrim(p_display_name));
  return v_id;
end;
$$;

-- Что за список: показываем до вступления, только по точной ссылке.
create or replace function public.get_list_invite(p_token text)
returns jsonb
language sql stable security definer
set search_path = ''
as $$
  select jsonb_build_object('name', l.name, 'ownerName', m.display_name)
  from public.shared_list_invites i
  join public.shared_lists l on l.id = i.list_id
  join public.shared_list_members m on m.list_id = l.id and m.user_id = l.owner_id
  where i.token = p_token and (select auth.uid()) is not null;
$$;

-- Вступление по ссылке. Не больше 20 участников.
create or replace function public.join_shared_list(p_token text, p_display_name text)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_list uuid;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  select l.id into v_list
  from public.shared_list_invites i
  join public.shared_lists l on l.id = i.list_id
  where i.token = p_token
  for update of l;
  if v_list is null then
    return null;
  end if;
  if exists (select 1 from public.shared_list_members where list_id = v_list and user_id = v_user) then
    return v_list;
  end if;
  if (select count(*) from public.shared_list_members where list_id = v_list) >= 20 then
    raise exception 'list is full' using errcode = 'P0001', hint = 'TOO_MANY_MEMBERS';
  end if;
  insert into public.shared_list_members (list_id, user_id, display_name)
  values (v_list, v_user, btrim(p_display_name));
  return v_list;
end;
$$;

-- 5. Удаление своего аккаунта. Работает только в первые 5 минут после ввода пароля:
-- чужая открытая вкладка или украденный токен аккаунт не удалит.
-- Записи, подборки, цели и свои общие списки база удаляет следом (on delete cascade).
create or replace function public.delete_my_account()
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_claims jsonb := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
  v_login numeric;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  select max((entry ->> 'timestamp')::numeric) into v_login
  from jsonb_array_elements(
    case when jsonb_typeof(v_claims -> 'amr') = 'array' then v_claims -> 'amr' else '[]'::jsonb end
  ) as entry
  where entry ->> 'method' = 'password';
  if v_login is null or v_login < extract(epoch from now()) - 300 then
    raise exception 'password required' using errcode = 'P0001', hint = 'PASSWORD_REQUIRED';
  end if;
  delete from auth.users where id = v_user;
end;
$$;

revoke all on function public.create_shared_list(text, text), public.get_list_invite(text),
  public.join_shared_list(text, text), public.delete_my_account() from public, anon, authenticated;
grant execute on function public.create_shared_list(text, text), public.get_list_invite(text),
  public.join_shared_list(text, text), public.delete_my_account() to authenticated;

commit;
