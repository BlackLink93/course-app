-- Обновление «КиноВечер»: tmdb_id, метаданные TMDB, статус «Брошено»,
-- дополнительные жанры, пересмотры, личные подборки и связанные проверки.
-- Файл можно выполнить повторно, но после него обязательно выполнить и все более новые:
-- он заново выдаёт права на столбцы, а новых столбцов ещё не знает.

begin;

-- 1. Новые поля media_entries.
alter table public.media_entries
  add column if not exists tmdb_id integer,
  add column if not exists original_title text not null default '',
  add column if not exists tmdb_rating numeric(3, 1),
  add column if not exists director text not null default '',
  add column if not exists cast_names text not null default '',
  add column if not exists rewatch_count integer not null default 0;

-- Статус «Брошено» и проверки новых и связанных полей.
alter table public.media_entries
  drop constraint if exists media_entries_status_allowed,
  add constraint media_entries_status_allowed
    check (status in ('planned', 'watching', 'watched', 'dropped')),
  drop constraint if exists media_entries_tmdb_id_positive,
  add constraint media_entries_tmdb_id_positive
    check (tmdb_id is null or tmdb_id >= 1),
  drop constraint if exists media_entries_original_title_length,
  add constraint media_entries_original_title_length
    check (char_length(original_title) <= 150),
  drop constraint if exists media_entries_tmdb_rating_range,
  add constraint media_entries_tmdb_rating_range
    check (tmdb_rating is null or (tmdb_rating >= 0 and tmdb_rating <= 10)),
  drop constraint if exists media_entries_director_length,
  add constraint media_entries_director_length
    check (char_length(director) <= 150),
  drop constraint if exists media_entries_cast_names_length,
  add constraint media_entries_cast_names_length
    check (char_length(cast_names) <= 300),
  drop constraint if exists media_entries_rewatch_count_range,
  add constraint media_entries_rewatch_count_range
    check (rewatch_count between 0 and 999),
  drop constraint if exists media_entries_position_lte_runtime,
  add constraint media_entries_position_lte_runtime
    check (runtime_min is null or position_min is null or position_min <= runtime_min),
  drop constraint if exists media_entries_episode_lte_season,
  add constraint media_entries_episode_lte_season
    check (season_episodes is null or episode is null or episode <= season_episodes);

-- Обновляем колоночный UPDATE: служебные столбцы по-прежнему закрыты.
revoke update on table public.media_entries from authenticated;
grant update (
  genre_id, title, description, kind, status, release_year, rating, favorite,
  note, watched_on, runtime_min, position_min, season, episode,
  season_episodes, poster_path, watch_url, tmdb_poster,
  tmdb_id, original_title, tmdb_rating, director, cast_names, rewatch_count
) on table public.media_entries to authenticated;

-- 2. Дополнительные жанры записи (связь многие-ко-многим с genres).
create table if not exists public.media_entry_genres (
  media_id uuid not null references public.media_entries(id) on delete cascade,
  genre_id text not null references public.genres(id)
    on update cascade on delete restrict,
  primary key (media_id, genre_id)
);

create index if not exists media_entry_genres_genre_id_idx
  on public.media_entry_genres (genre_id);

alter table public.media_entry_genres enable row level security;

revoke all on table public.media_entry_genres from anon, authenticated;
grant select, insert, delete on table public.media_entry_genres to authenticated;

drop policy if exists "media_entry_genres select own" on public.media_entry_genres;
create policy "media_entry_genres select own"
on public.media_entry_genres for select to authenticated
using (exists (
  select 1 from public.media_entries m
  where m.id = media_id and m.owner_id = (select auth.uid())
));

drop policy if exists "media_entry_genres insert own" on public.media_entry_genres;
create policy "media_entry_genres insert own"
on public.media_entry_genres for insert to authenticated
with check (exists (
  select 1 from public.media_entries m
  where m.id = media_id and m.owner_id = (select auth.uid())
));

drop policy if exists "media_entry_genres delete own" on public.media_entry_genres;
create policy "media_entry_genres delete own"
on public.media_entry_genres for delete to authenticated
using (exists (
  select 1 from public.media_entries m
  where m.id = media_id and m.owner_id = (select auth.uid())
));

-- 3. Личные подборки (коллекции) пользователя.
create table if not exists public.collections (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  description text not null default '',
  created_at timestamptz not null default now(),
  constraint collections_name_length
    check (char_length(btrim(name)) between 1 and 80),
  constraint collections_description_length
    check (char_length(description) <= 300)
);

create unique index if not exists collections_owner_name_uidx
  on public.collections (owner_id, lower(btrim(name)));

alter table public.collections enable row level security;

revoke all on table public.collections from anon, authenticated;
grant select, insert, delete on table public.collections to authenticated;
grant update (name, description) on table public.collections to authenticated;

drop policy if exists "collections select own" on public.collections;
create policy "collections select own"
on public.collections for select to authenticated
using ((select auth.uid()) is not null and (select auth.uid()) = owner_id);

drop policy if exists "collections insert own" on public.collections;
create policy "collections insert own"
on public.collections for insert to authenticated
with check ((select auth.uid()) is not null and (select auth.uid()) = owner_id);

drop policy if exists "collections update own" on public.collections;
create policy "collections update own"
on public.collections for update to authenticated
using ((select auth.uid()) is not null and (select auth.uid()) = owner_id)
with check ((select auth.uid()) is not null and (select auth.uid()) = owner_id);

drop policy if exists "collections delete own" on public.collections;
create policy "collections delete own"
on public.collections for delete to authenticated
using ((select auth.uid()) is not null and (select auth.uid()) = owner_id);

-- 4. Связь подборок и записей.
create table if not exists public.collection_items (
  collection_id uuid not null references public.collections(id) on delete cascade,
  media_id uuid not null references public.media_entries(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (collection_id, media_id)
);

create index if not exists collection_items_media_id_idx
  on public.collection_items (media_id);

alter table public.collection_items enable row level security;

revoke all on table public.collection_items from anon, authenticated;
grant select, insert, delete on table public.collection_items to authenticated;

drop policy if exists "collection_items select own" on public.collection_items;
create policy "collection_items select own"
on public.collection_items for select to authenticated
using (exists (
  select 1 from public.collections c
  where c.id = collection_id and c.owner_id = (select auth.uid())
));

drop policy if exists "collection_items insert own" on public.collection_items;
create policy "collection_items insert own"
on public.collection_items for insert to authenticated
with check (
  exists (
    select 1 from public.collections c
    where c.id = collection_id and c.owner_id = (select auth.uid())
  )
  and exists (
    select 1 from public.media_entries m
    where m.id = media_id and m.owner_id = (select auth.uid())
  )
);

drop policy if exists "collection_items delete own" on public.collection_items;
create policy "collection_items delete own"
on public.collection_items for delete to authenticated
using (exists (
  select 1 from public.collections c
  where c.id = collection_id and c.owner_id = (select auth.uid())
));

commit;
