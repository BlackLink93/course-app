-- Внешний идентификатор фильма (например, ID на Кинопоиске) в media_entries.
-- Файл можно выполнить повторно.

begin;

alter table public.media_entries
  add column if not exists source_id text;

alter table public.media_entries
  drop constraint if exists media_entries_source_id_format,
  add constraint media_entries_source_id_format
    check (source_id is null or (char_length(source_id) <= 64 and source_id ~ '^[A-Za-z0-9_-]+$'));

revoke update on table public.media_entries from authenticated;
grant update (
  genre_id, title, description, kind, status, release_year, rating, favorite,
  note, watched_on, runtime_min, position_min, season, episode,
  season_episodes, poster_path, watch_url, tmdb_poster,
  tmdb_id, original_title, tmdb_rating, director, cast_names, rewatch_count,
  stream_url, source_id
) on table public.media_entries to authenticated;

commit;
