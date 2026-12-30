-- Samuel's World: run this once in Supabase -> SQL Editor -> New query -> Run.
-- Safe to run again: it only creates what is missing.

create extension if not exists pgcrypto;

-- Messages ------------------------------------------------------------------
create table if not exists public.messages (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 60),
  message     text not null check (char_length(message) between 1 and 1000),
  memorable   text check (memorable is null or char_length(memorable) <= 200),
  image_path  text,
  lat         double precision not null check (lat between -90 and 90),
  lng         double precision not null check (lng between -180 and 180),
  created_at  timestamptz not null default now()
);
create index if not exists messages_created_at_idx on public.messages (created_at desc);

-- Reactions -----------------------------------------------------------------
create table if not exists public.reactions (
  id          uuid primary key default gen_random_uuid(),
  message_id  uuid not null references public.messages (id) on delete cascade,
  emoji       text not null check (emoji in ('❤️', '🎉', '🙏', '🔥', '😂', '👏')),
  visitor_id  uuid not null,
  created_at  timestamptz not null default now(),
  unique (message_id, emoji, visitor_id)
);
create index if not exists reactions_message_idx on public.reactions (message_id);

-- One reaction per person per message (picking a new emoji replaces the old one).
-- Clear any older duplicates first, keeping each person's most recent reaction.
delete from public.reactions r
using public.reactions newer
where r.message_id = newer.message_id
  and r.visitor_id = newer.visitor_id
  and (r.created_at, r.id) < (newer.created_at, newer.id);
create unique index if not exists reactions_one_per_visitor on public.reactions (message_id, visitor_id);

create or replace view public.reaction_counts
with (security_invoker = true) as
  select message_id, emoji, count(*)::int as count
  from public.reactions
  group by message_id, emoji;

-- Row Level Security --------------------------------------------------------
-- All reads and writes go through the site's server (Supabase secret key, kept in Vercel
-- environment variables), which validates input. RLS stays on as a safety net.
alter table public.messages  enable row level security;
alter table public.reactions enable row level security;

-- No public policies at all: the site never talks to Supabase from the browser, so the
-- anon/public API gets nothing. (Reactions hold anonymous visitor IDs, which are what lets a
-- visitor remove their own reaction; exposing them would let anyone remove anyone's.)
drop policy if exists "Public can read messages" on public.messages;
drop policy if exists "Public can read reactions" on public.reactions;

revoke all on public.messages, public.reactions, public.reaction_counts from anon, authenticated;

-- Photo storage -------------------------------------------------------------
-- Public bucket: anyone can view a photo by URL; only the server can upload.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- To delete an unwanted message later (its reactions go with it):
--   delete from public.messages where id = '...';
-- and remove its photo in Storage -> photos.
