-- Личная версия каталога «КиноВечер».
-- Ничего не удаляет: старые записи и старая версия сайта продолжают работать.
-- Файл можно выполнить повторно, но после него обязательно выполнить и все более новые:
-- он заново выдаёт права на столбцы, а новых столбцов ещё не знает.

begin;

-- 1. Новые поля записи.
alter table public.media_entries
  add column if not exists note text not null default '',
  add column if not exists watched_on date,
  add column if not exists runtime_min integer,
  add column if not exists position_min integer,
  add column if not exists season integer,
  add column if not exists episode integer,
  add column if not exists season_episodes integer,
  add column if not exists poster_path text,
  add column if not exists watch_url text,
  add column if not exists tmdb_poster text,
  add column if not exists updated_at timestamptz not null default now();

-- Оценка появляется после просмотра, поэтому может быть пустой.
alter table public.media_entries alter column rating drop not null;

-- Короткие названия тоже бывают: «Ма», «9».
alter table public.media_entries
  drop constraint if exists media_entries_title_length,
  add constraint media_entries_title_length
    check (char_length(btrim(title)) between 1 and 150);

alter table public.media_entries
  drop constraint if exists media_entries_note_length,
  add constraint media_entries_note_length
    check (char_length(note) <= 2000),
  drop constraint if exists media_entries_runtime_range,
  add constraint media_entries_runtime_range
    check (runtime_min between 1 and 1000),
  drop constraint if exists media_entries_position_range,
  add constraint media_entries_position_range
    check (position_min between 0 and 1000),
  drop constraint if exists media_entries_season_range,
  add constraint media_entries_season_range
    check (season between 1 and 100),
  drop constraint if exists media_entries_episode_range,
  add constraint media_entries_episode_range
    check (episode between 0 and 2000),
  drop constraint if exists media_entries_season_episodes_range,
  add constraint media_entries_season_episodes_range
    check (season_episodes between 1 and 2000),
  -- Только обычная защищённая ссылка: javascript: и подобное не пройдёт.
  drop constraint if exists media_entries_watch_url_https,
  add constraint media_entries_watch_url_https
    check (char_length(watch_url) <= 1000 and watch_url ~ '^https://[^[:space:]]+$'),
  -- Имя картинки в кинобазе TMDB, а не произвольный адрес.
  drop constraint if exists media_entries_tmdb_poster_name,
  add constraint media_entries_tmdb_poster_name
    check (char_length(tmdb_poster) <= 100 and tmdb_poster ~ '^/[A-Za-z0-9_-]+\.(jpg|png)$'),
  -- Постер лежит только в папке владельца записи.
  drop constraint if exists media_entries_poster_own_folder,
  add constraint media_entries_poster_own_folder
    check (poster_path ~ ('^' || owner_id::text || '/[0-9a-f-]{36}\.(webp|jpg)$'));

-- 2. Время последнего изменения ставит база, а не браузер.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

revoke all on function public.set_updated_at() from public, anon, authenticated;

drop trigger if exists media_entries_set_updated_at on public.media_entries;
create trigger media_entries_set_updated_at
before update on public.media_entries
for each row execute function public.set_updated_at();

-- 3. Права точнее: изменять можно только содержание записи.
-- id, owner_id, created_at и updated_at из браузера не меняются.
revoke update on table public.media_entries from authenticated;
grant update (
  genre_id, title, description, kind, status, release_year, rating, favorite,
  note, watched_on, runtime_min, position_min, season, episode,
  season_episodes, poster_path, watch_url, tmdb_poster
) on table public.media_entries to authenticated;

-- 4. Новые жанры.
insert into public.genres (id, name)
values
  ('action', 'Боевик'),
  ('adventure', 'Приключения'),
  ('fantasy', 'Фэнтези'),
  ('horror', 'Ужасы'),
  ('romance', 'Мелодрама'),
  ('detective', 'Детектив'),
  ('history', 'Исторический'),
  ('war', 'Военный'),
  ('documentary', 'Документальный'),
  ('family', 'Семейный')
on conflict do nothing;

-- 5. Закрытое хранилище постеров. Файл виден только своему владельцу:
-- первая папка в пути — id пользователя.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('posters', 'posters', false, 1048576, array['image/webp', 'image/jpeg'])
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "posters select own" on storage.objects;
create policy "posters select own"
on storage.objects for select to authenticated
using (bucket_id = 'posters'
  and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "posters insert own" on storage.objects;
create policy "posters insert own"
on storage.objects for insert to authenticated
with check (bucket_id = 'posters'
  and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists "posters delete own" on storage.objects;
create policy "posters delete own"
on storage.objects for delete to authenticated
using (bucket_id = 'posters'
  and (storage.foldername(name))[1] = (select auth.uid())::text);

commit;
