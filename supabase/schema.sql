-- Timetable planner: schema, Row Level Security, and the share function.
-- Run this once in the Supabase SQL editor (Dashboard → SQL → New query).
--
-- Model: one row per user in `timetables`, keyed by auth.users.id. RLS means a
-- signed-in user can only ever touch their own row. Public share links read
-- through get_shared_timetable(), which matches on an unguessable token and
-- returns only sessions + a display name, so the table itself is never exposed.

create table if not exists public.timetables (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  sessions   jsonb not null default '[]'::jsonb,
  share_token text unique,
  updated_at timestamptz not null default now()
);

create index if not exists timetables_share_token_idx
  on public.timetables (share_token)
  where share_token is not null;

alter table public.timetables enable row level security;

-- Owner can read their row.
drop policy if exists "read own timetable" on public.timetables;
create policy "read own timetable"
  on public.timetables for select
  to authenticated
  using (auth.uid() = user_id);

-- Owner can insert their own row, and only under their own id.
drop policy if exists "insert own timetable" on public.timetables;
create policy "insert own timetable"
  on public.timetables for insert
  to authenticated
  with check (auth.uid() = user_id);

-- Owner can update their row, but cannot reassign it to someone else.
drop policy if exists "update own timetable" on public.timetables;
create policy "update own timetable"
  on public.timetables for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Owner can delete their row.
drop policy if exists "delete own timetable" on public.timetables;
create policy "delete own timetable"
  on public.timetables for delete
  to authenticated
  using (auth.uid() = user_id);

-- Public, token-scoped read. Runs with definer rights so anonymous visitors can
-- read a shared row without a broad SELECT policy on the table. Only the fields
-- needed for the viewer are returned; user_id and email never leave the server.
create or replace function public.get_shared_timetable(p_token text)
returns table (
  sessions   jsonb,
  owner_name text,
  updated_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select
    t.sessions,
    coalesce(
      u.raw_user_meta_data ->> 'full_name',
      split_part(u.email, '@', 1)
    ) as owner_name,
    t.updated_at
  from public.timetables t
  join auth.users u on u.id = t.user_id
  where t.share_token = p_token
    and p_token is not null
    and length(p_token) >= 16
  limit 1;
$$;

revoke all on function public.get_shared_timetable(text) from public;
grant execute on function public.get_shared_timetable(text) to anon, authenticated;
