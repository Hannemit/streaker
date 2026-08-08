-- ==================================================================
-- Streaker database schema
-- Run this once in your Supabase project:
--   Dashboard → SQL Editor → New query → paste all of this → Run
-- ==================================================================

-- One row per streak, owned by a user.
create table if not exists public.streaks (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  name       text not null,
  emoji      text not null default '⭐',
  color      text not null default '#7c5cff',
  cadence    text not null default 'daily',        -- 'daily' | 'weekdays'
  history    jsonb not null default '[]'::jsonb,    -- array of "YYYY-MM-DD"
  longest    int  not null default 0,
  created    text,                                  -- "YYYY-MM-DD" the streak was made
  sort       bigint not null default 0,             -- ordering (created timestamp)
  updated_at timestamptz not null default now()
);

create index if not exists streaks_user_idx on public.streaks (user_id);

-- ------------------------------------------------------------------
-- Row Level Security: every user can only see/change THEIR OWN rows.
-- This is what makes multi-user safe with a public anon key.
-- ------------------------------------------------------------------
alter table public.streaks enable row level security;

drop policy if exists "streaks_select_own" on public.streaks;
drop policy if exists "streaks_insert_own" on public.streaks;
drop policy if exists "streaks_update_own" on public.streaks;
drop policy if exists "streaks_delete_own" on public.streaks;

create policy "streaks_select_own"
  on public.streaks for select
  using (auth.uid() = user_id);

create policy "streaks_insert_own"
  on public.streaks for insert
  with check (auth.uid() = user_id);

create policy "streaks_update_own"
  on public.streaks for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy "streaks_delete_own"
  on public.streaks for delete
  using (auth.uid() = user_id);
