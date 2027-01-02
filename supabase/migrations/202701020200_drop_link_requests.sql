-- Одобрение ссылок убрано: ссылки пользователей остаются личными,
-- общими становятся только ссылки владельца сайта. Общие ссылки не меняются.
-- Файл можно выполнить повторно. Выполнять после публикации нового кода.

begin;

-- 1. Триггер снова занимается только ссылками владельца сайта.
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

revoke all on function private.share_admin_link() from public, anon, authenticated;

-- 2. Заявки больше не нужны.
drop trigger if exists drop_link_request on public.media_entries;
drop function if exists private.drop_link_request();
drop function if exists public.review_link_request(uuid, boolean);
drop table if exists public.watch_link_requests;

commit;
