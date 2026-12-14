alter table public.media_entries
  drop constraint if exists media_entries_genre_id_fkey;

alter table public.media_entries
  add constraint media_entries_genre_id_fkey
  foreign key (genre_id) references public.genres(id)
  on update cascade on delete restrict;

-- Ускоряет список: записи пользователя с фильтром по статусу.
create index if not exists media_entries_owner_status_idx
  on public.media_entries (owner_id, status);

-- Ускоряет фильтр по жанру и проверку при удалении жанра.
create index if not exists media_entries_genre_id_idx
  on public.media_entries (genre_id);