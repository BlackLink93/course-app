-- Обновление «КиноВечер» v2: публичные ссылки на подборки и цели на год.
-- Файл можно выполнить повторно.

begin;

-- 1. Публичный доступ к подборкам по секретной ссылке.
alter table public.collections
  add column if not exists share_token text,
  add column if not exists share_notes boolean not null default false;

alter table public.collections
  drop constraint if exists collections_share_token_format,
  add constraint collections_share_token_format
    check (share_token is null or share_token ~ '^[a-f0-9]{24}$');

create unique index if not exists collections_share_token_uidx
  on public.collections (share_token)
  where share_token is not null;

revoke update on table public.collections from authenticated;
grant update (name, description, share_token, share_notes)
  on table public.collections to authenticated;

-- Безопасная функция чтения ОДНОЙ подборки по точному 96-битному токену.
-- Не раскрывает owner_id, приватные постеры Storage и чужие заметки (если share_notes = false).
create or replace function public.get_shared_collection(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_col record;
  v_items jsonb;
begin
  if p_token is null or p_token !~ '^[a-f0-9]{24}$' then
    return null;
  end if;

  select c.id, c.name, c.description, c.share_notes, c.created_at
  into v_col
  from public.collections c
  where c.share_token = p_token;

  if not found then
    return null;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'id', m.id,
        'title', m.title,
        'originalTitle', m.original_title,
        'description', m.description,
        'kind', m.kind,
        'status', m.status,
        'year', m.release_year,
        'rating', m.rating,
        'tmdbRating', m.tmdb_rating,
        'genre', m.genre_id,
        'genreName', g.name,
        'runtime', m.runtime_min,
        'director', m.director,
        'tmdbPoster', m.tmdb_poster,
        'favorite', m.favorite,
        'note', case when v_col.share_notes then m.note else '' end
      )
      order by ci.added_at desc
    ),
    '[]'::jsonb
  )
  into v_items
  from public.collection_items ci
  join public.media_entries m on m.id = ci.media_id
  join public.genres g on g.id = m.genre_id
  where ci.collection_id = v_col.id;

  return jsonb_build_object(
    'name', v_col.name,
    'description', v_col.description,
    'shareNotes', v_col.share_notes,
    'items', v_items
  );
end;
$$;

revoke all on function public.get_shared_collection(text) from public;
grant execute on function public.get_shared_collection(text) to anon, authenticated;

-- 2. Годовая цель просмотров (киночеллендж).
create table if not exists public.user_goals (
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  year integer not null,
  target_count integer not null,
  updated_at timestamptz not null default now(),
  primary key (owner_id, year),
  constraint user_goals_year_range check (year between 2000 and 2100),
  constraint user_goals_target_range check (target_count between 1 and 1000)
);

drop trigger if exists user_goals_set_updated_at on public.user_goals;
create trigger user_goals_set_updated_at
before update on public.user_goals
for each row execute function public.set_updated_at();

alter table public.user_goals enable row level security;

revoke all on table public.user_goals from anon, authenticated;
grant select, insert, delete on table public.user_goals to authenticated;
grant update (target_count) on table public.user_goals to authenticated;

drop policy if exists "user_goals select own" on public.user_goals;
create policy "user_goals select own"
on public.user_goals for select to authenticated
using ((select auth.uid()) is not null and (select auth.uid()) = owner_id);

drop policy if exists "user_goals insert own" on public.user_goals;
create policy "user_goals insert own"
on public.user_goals for insert to authenticated
with check ((select auth.uid()) is not null and (select auth.uid()) = owner_id);

drop policy if exists "user_goals update own" on public.user_goals;
create policy "user_goals update own"
on public.user_goals for update to authenticated
using ((select auth.uid()) is not null and (select auth.uid()) = owner_id)
with check ((select auth.uid()) is not null and (select auth.uid()) = owner_id);

drop policy if exists "user_goals delete own" on public.user_goals;
create policy "user_goals delete own"
on public.user_goals for delete to authenticated
using ((select auth.uid()) is not null and (select auth.uid()) = owner_id);

commit;
