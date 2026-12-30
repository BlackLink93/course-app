-- Общие ссылки на просмотр: владелец сайта вставляет ссылку в свою запись,
-- и её видят все вошедшие пользователи у того же фильма (по номеру TMDB).
-- Файл можно выполнить повторно. Выполнять до публикации нового кода.
-- Владельца сайта добавляют отдельно, вручную в SQL Editor:
--   insert into public.catalog_admins (user_id) values ('<id пользователя из Authentication>');

begin;

create schema if not exists private;

-- 1. Кто может давать общие ссылки. Через сайт список изменить нельзя.
create table if not exists public.catalog_admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.catalog_admins enable row level security;
revoke all on table public.catalog_admins from public, anon, authenticated;
grant select on table public.catalog_admins to authenticated;

drop policy if exists "Каждый видит только себя" on public.catalog_admins;
create policy "Каждый видит только себя" on public.catalog_admins
for select to authenticated using ((select auth.uid()) = user_id);

-- 2. Сами ссылки. Писать в таблицу напрямую не может никто: это делает только триггер ниже.
create table if not exists public.shared_watch_links (
  kind text not null check (kind in ('movie', 'series')),
  tmdb_id integer not null check (tmdb_id > 0),
  url text not null check (char_length(url) <= 1000 and url ~ '^https://'),
  updated_at timestamptz not null default now(),
  primary key (kind, tmdb_id)
);
alter table public.shared_watch_links enable row level security;
revoke all on table public.shared_watch_links from public, anon, authenticated;
grant select on table public.shared_watch_links to authenticated;

drop policy if exists "Общие ссылки видят вошедшие" on public.shared_watch_links;
create policy "Общие ссылки видят вошедшие" on public.shared_watch_links
for select to authenticated using (true);

-- 3. Всем показываем только ссылки на официальные сервисы.
-- Тот же список — в frontend/src/lib/sharedHosts.ts.
create or replace function private.is_shareable_url(p_url text)
returns boolean language sql immutable set search_path = ''
as $$
  select coalesce(p_url ~* ('^https://([a-z0-9-]+\.)*('
    || 'kinopoisk\.ru|ivi\.ru|ivi\.tv|okko\.tv|wink\.ru|kion\.ru|start\.ru|premier\.one|smotrim\.ru|amediateka\.ru|'
    || 'rutube\.ru|vkvideo\.ru|vk\.com|vk\.ru|ok\.ru|youtube\.com|youtu\.be|vimeo\.com|dailymotion\.com|'
    || 'netflix\.com|primevideo\.com|disneyplus\.com|hbomax\.com|tv\.apple\.com|mubi\.com|'
    || 'kinokino\.win|fixtyflux\.cfd|'
    || ')([/?#]|$)'), false)
$$;

-- 4. Запись владельца сайта изменилась — обновляем общую ссылку.
create or replace function private.share_admin_link()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.catalog_admins a where a.user_id = new.owner_id) then
    return null;
  end if;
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
end $$;

revoke all on function private.is_shareable_url(text), private.share_admin_link()
from public, anon, authenticated;

drop trigger if exists share_admin_link on public.media_entries;
create trigger share_admin_link
after insert or update of watch_url, tmdb_id, kind on public.media_entries
for each row execute function private.share_admin_link();

commit;
