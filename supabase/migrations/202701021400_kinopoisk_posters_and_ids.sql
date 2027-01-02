-- Кинобаза сайта теперь Кинопоиск, а не TMDB.
-- Файл можно выполнить повторно: номера заменяются только один раз.

begin;

-- 1. Постер — имя картинки TMDB или полный адрес с известного сервера.
-- Тот же список: backend/src/validation.ts и img-src во frontend/vite.config.ts.
alter table public.media_entries
  drop constraint if exists media_entries_tmdb_poster_name,
  add constraint media_entries_tmdb_poster_name
    check (tmdb_poster is null or (char_length(tmdb_poster) <= 300 and (
      tmdb_poster ~ '^/[A-Za-z0-9_-]+\.(jpg|png)$'
      or tmdb_poster ~ '^https://(image\.tmdb\.org|image\.openmoviedb\.com|([a-z0-9-]+\.)+yandex\.net)/[A-Za-z0-9._~%/-]+$')));

alter table public.shared_list_items
  drop constraint if exists shared_list_items_tmdb_poster_name,
  add constraint shared_list_items_tmdb_poster_name
    check (tmdb_poster is null or (char_length(tmdb_poster) <= 300 and (
      tmdb_poster ~ '^/[A-Za-z0-9_-]+\.(jpg|png)$'
      or tmdb_poster ~ '^https://(image\.tmdb\.org|image\.openmoviedb\.com|([a-z0-9-]+\.)+yandex\.net)/[A-Za-z0-9._~%/-]+$')));

-- 2. В tmdb_id хранится номер в кинобазе сайта. Номера TMDB у старых записей меняем
-- на номера Кинопоиска из source_id. Прежние номера остаются в закрытой таблице.
do $$
begin
  if to_regclass('private.old_tmdb_ids') is not null then
    return;
  end if;

  create table private.old_tmdb_ids as
    select 'media_entries' as source, id, kind::text as kind, tmdb_id, source_id as kinopoisk_id, null::text as url
    from public.media_entries where tmdb_id is not null
    union all
    select 'shared_list_items', id, kind::text, tmdb_id, null, null
    from public.shared_list_items where tmdb_id is not null
    union all
    select 'shared_watch_links', null, kind, tmdb_id, null, url
    from public.shared_watch_links;
  alter table private.old_tmdb_ids enable row level security;
  revoke all on table private.old_tmdb_ids from public, anon, authenticated;

  create temporary table kp_map on commit drop as
    select distinct on (kind, tmdb_id) kind, tmdb_id, kinopoisk_id::integer as kp_id
    from (
      select kind, tmdb_id, kinopoisk_id from private.old_tmdb_ids where kinopoisk_id is not null
      -- Записей с этими двумя фильмами уже нет, но общие ссылки на них остались.
      union all values ('movie', 20803, '42664'), ('movie', 27578, '432550')
    ) pairs
    order by kind, tmdb_id, kinopoisk_id;

  -- Без триггеров: дата изменения записей и общие ссылки не должны сдвинуться.
  alter table public.media_entries disable trigger user;
  -- Номера Кинопоиска нет — поле очищаем, сайт найдёт фильм по названию и году.
  update public.media_entries set tmdb_id = source_id::integer where tmdb_id is not null;
  alter table public.media_entries enable trigger user;

  update public.shared_list_items i
  set tmdb_id = (select m.kp_id from kp_map m where m.kind = i.kind::text and m.tmdb_id = i.tmdb_id)
  where i.tmdb_id is not null;

  create temporary table kp_links on commit drop as
    select distinct on (l.kind, m.kp_id) l.kind, m.kp_id, l.url, l.updated_at
    from public.shared_watch_links l join kp_map m on m.kind = l.kind and m.tmdb_id = l.tmdb_id
    order by l.kind, m.kp_id, l.updated_at desc;
  delete from public.shared_watch_links;
  insert into public.shared_watch_links (kind, tmdb_id, url, updated_at)
    select kind, kp_id, url, updated_at from kp_links;
end $$;

commit;
