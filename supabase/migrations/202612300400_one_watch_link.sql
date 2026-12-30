-- Одна ссылка на просмотр вместо двух: stream_url переезжает в watch_url.
-- Файл можно выполнить повторно. Выполнять ПОСЛЕ публикации нового кода:
-- прежняя версия сайта читала столбец stream_url.

begin;

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'media_entries' and column_name = 'stream_url'
  ) then
    update public.media_entries set watch_url = stream_url
    where watch_url is null and stream_url is not null and char_length(stream_url) <= 1000;
    alter table public.media_entries drop column stream_url;
  end if;
end $$;

commit;
