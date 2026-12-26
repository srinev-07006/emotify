-- Run this once in your Supabase Dashboard -> SQL Editor
-- Uses emotify_* tables with UUID user_id (auth.users) so it won't conflict
-- with any existing Hibernate/Spring Boot bigint tables.

create table if not exists public.emotify_history (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  emotion text not null,
  confidence double precision not null,
  detected_at timestamptz not null default now()
);

create table if not exists public.emotify_playlists (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.emotify_playlist_songs (
  id bigint generated always as identity primary key,
  playlist_id bigint not null references public.emotify_playlists(id) on delete cascade,
  title text not null,
  artist text,
  album text,
  album_art text,
  song_url text,
  preview_url text,
  source text,
  added_at timestamptz not null default now()
);

create table if not exists public.emotify_song_feedback (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  song_title text not null,
  song_artist text not null default '',
  emotion text not null,
  liked boolean not null,
  created_at timestamptz not null default now(),
  constraint emotify_song_feedback_unique unique (user_id, song_title, song_artist, emotion)
);

alter table public.emotify_history enable row level security;
alter table public.emotify_playlists enable row level security;
alter table public.emotify_playlist_songs enable row level security;
alter table public.emotify_song_feedback enable row level security;

drop policy if exists "Users manage own emotion history" on public.emotify_history;
create policy "Users manage own emotion history"
  on public.emotify_history for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage own playlists" on public.emotify_playlists;
create policy "Users manage own playlists"
  on public.emotify_playlists for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users manage songs in own playlists" on public.emotify_playlist_songs;
create policy "Users manage songs in own playlists"
  on public.emotify_playlist_songs for all
  using (
    exists (
      select 1 from public.emotify_playlists p
      where p.id = playlist_id and p.user_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.emotify_playlists p
      where p.id = playlist_id and p.user_id = auth.uid()
    )
  );

drop policy if exists "Users manage own song feedback" on public.emotify_song_feedback;
create policy "Users manage own song feedback"
  on public.emotify_song_feedback for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
