-- Галочки просмотренных серий и номер фильма на Кинопоиске.
-- Файл можно выполнить повторно. Выполнять до публикации нового кода.

begin;

-- { "1": [1, 2, 3], "2": [1] } — сезон и просмотренные в нём серии.
alter table public.media_entries
  add column if not exists episodes jsonb not null default '{}'::jsonb;

alter table public.media_entries
  drop constraint if exists media_entries_episodes_object,
  add constraint media_entries_episodes_object
    check (jsonb_typeof(episodes) = 'object' and char_length(episodes::text) <= 50000);

-- Номер на Кинопоиске состоит только из цифр. Другие значения для ссылки не годятся.
update public.media_entries set source_id = null where source_id !~ '^[1-9][0-9]{0,9}$';

alter table public.media_entries
  drop constraint if exists media_entries_source_id_format,
  add constraint media_entries_source_id_format
    check (source_id is null or source_id ~ '^[1-9][0-9]{0,9}$');

grant update (episodes) on table public.media_entries to authenticated;

commit;
