-- Поддержка потокового видео (HLS .m3u8 / MP4) в media_entries.
-- Файл можно выполнить повторно.

begin;

alter table public.media_entries
  add column if not exists stream_url text;

alter table public.media_entries
  drop constraint if exists media_entries_stream_url_https,
  add constraint media_entries_stream_url_https
    check (stream_url is null or (char_length(stream_url) <= 2000 and stream_url ~ '^https://[^[:space:]]+$'));

revoke update on table public.media_entries from authenticated;
grant update (
  genre_id, title, description, kind, status, release_year, rating, favorite,
  note, watched_on, runtime_min, position_min, season, episode,
  season_episodes, poster_path, watch_url, tmdb_poster,
  tmdb_id, original_title, tmdb_rating, director, cast_names, rewatch_count,
  stream_url
) on table public.media_entries to authenticated;

commit;
