-- Ссылки пользователей на одобрение. Человек вставил в свою запись ссылку на сервис из списка —
-- владелец сайта видит её и решает, станет ли она общей.
-- Файл можно выполнить повторно. Выполнять до публикации нового кода.

begin;

-- 1. Заявки. Писать в таблицу напрямую не может никто: это делают триггер и функция ниже.
create table if not exists public.watch_link_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('movie', 'series')),
  tmdb_id integer not null check (tmdb_id > 0),
  title text not null,
  release_year integer not null,
  url text not null check (char_length(url) <= 1000 and url ~ '^https://'),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  unique (user_id, kind, tmdb_id)
);
create index if not exists watch_link_requests_status on public.watch_link_requests (status, created_at);
alter table public.watch_link_requests enable row level security;
revoke all on table public.watch_link_requests from public, anon, authenticated;
-- user_id не отдаём: владелец сайта видит ссылку и фильм, но не автора.
grant select (id, kind, tmdb_id, title, release_year, url, status, created_at)
  on table public.watch_link_requests to authenticated;

drop policy if exists "Заявки видит владелец сайта" on public.watch_link_requests;
create policy "Заявки видит владелец сайта" on public.watch_link_requests
for select to authenticated
using (exists (select 1 from public.catalog_admins a where a.user_id = (select auth.uid())));

-- 2. Запись изменилась: у владельца сайта ссылка становится общей сразу, у остальных — заявкой.
create or replace function private.share_admin_link()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if exists (select 1 from public.catalog_admins a where a.user_id = new.owner_id) then
    -- Ссылку убрали или заменили — прежнюю общую снимаем.
    if tg_op = 'UPDATE' and old.tmdb_id is not null and old.watch_url is distinct from new.watch_url then
      delete from public.shared_watch_links l
      where l.kind = old.kind::text and l.tmdb_id = old.tmdb_id and l.url = old.watch_url;
    end if;
    if new.tmdb_id is not null and private.is_shareable_url(new.watch_url) then
      insert into public.shared_watch_links (kind, tmdb_id, url)
      values (new.kind::text, new.tmdb_id, new.watch_url)
      on conflict (kind, tmdb_id) do update set url = excluded.url, updated_at = now();
    end if;
    return null;
  end if;

  if tg_op = 'UPDATE' and (old.watch_url, old.tmdb_id, old.kind) is not distinct from (new.watch_url, new.tmdb_id, new.kind) then
    return null;
  end if;
  -- Ссылку заменили или убрали — прежняя заявка больше не нужна.
  if tg_op = 'UPDATE' and old.tmdb_id is not null then
    delete from public.watch_link_requests r
    where r.user_id = old.owner_id and r.kind = old.kind::text and r.tmdb_id = old.tmdb_id;
  end if;
  if new.tmdb_id is not null and private.is_shareable_url(new.watch_url)
    and not exists (select 1 from public.shared_watch_links l
      where l.kind = new.kind::text and l.tmdb_id = new.tmdb_id and l.url = new.watch_url)
    -- От одного человека ждут не больше 50 заявок: очередь нельзя завалить.
    and (select count(*) from public.watch_link_requests r
      where r.user_id = new.owner_id and r.status = 'pending') < 50 then
    insert into public.watch_link_requests (user_id, kind, tmdb_id, title, release_year, url)
    values (new.owner_id, new.kind::text, new.tmdb_id, new.title, new.release_year, new.watch_url)
    on conflict (user_id, kind, tmdb_id) do update
      set url = excluded.url, title = excluded.title, release_year = excluded.release_year,
          status = 'pending', created_at = now()
      where watch_link_requests.url is distinct from excluded.url;
  end if;
  return null;
end $$;

-- Запись удалили — неразобранная заявка уходит вместе с ней.
create or replace function private.drop_link_request()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.watch_link_requests r
  where r.user_id = old.owner_id and r.kind = old.kind::text and r.tmdb_id = old.tmdb_id and r.status = 'pending';
  return null;
end $$;

drop trigger if exists drop_link_request on public.media_entries;
create trigger drop_link_request after delete on public.media_entries
for each row execute function private.drop_link_request();

-- 3. Решение владельца сайта. Ссылка ещё раз проходит проверку списка сервисов.
-- Отказ по уже одобренной заявке убирает общую ссылку.
create or replace function public.review_link_request(p_id uuid, p_approve boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  r public.watch_link_requests;
begin
  if not exists (select 1 from public.catalog_admins a where a.user_id = (select auth.uid())) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into r from public.watch_link_requests where id = p_id for update;
  if r.id is null then
    raise exception 'not found' using errcode = 'P0002';
  end if;
  if p_approve then
    if not private.is_shareable_url(r.url) then
      raise exception 'not shareable' using errcode = '22023';
    end if;
    insert into public.shared_watch_links (kind, tmdb_id, url)
    values (r.kind, r.tmdb_id, r.url)
    on conflict (kind, tmdb_id) do update set url = excluded.url, updated_at = now();
  elsif r.status = 'approved' then
    delete from public.shared_watch_links l where l.kind = r.kind and l.tmdb_id = r.tmdb_id and l.url = r.url;
  end if;
  update public.watch_link_requests set status = case when p_approve then 'approved' else 'rejected' end where id = p_id;
end $$;

revoke all on function private.share_admin_link(), private.drop_link_request(),
  public.review_link_request(uuid, boolean) from public, anon, authenticated;
grant execute on function public.review_link_request(uuid, boolean) to authenticated;

commit;
