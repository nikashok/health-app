-- ============================================================================
-- 0005 — workouts (session log: type, minutes, effort, optional calories burnt).
--
-- Backup target for the local-first workout log. Several rows per (user, day); the
-- device pushes idempotent upserts keyed by (user_id, sync_uuid), a client-owned text key.
--
-- kcal_burned is the user's own optional figure (e.g. from a watch), kept for reference.
-- The app never adds it to the calorie budget or intake insights.
--
-- Additive and idempotent (IF NOT EXISTS / DROP ... IF EXISTS); never drops data.
-- Run ONCE in the Supabase SQL editor. Until it is run, the app keeps workouts on the
-- device and skips them when backing up (everything else still backs up).
-- ============================================================================

create table if not exists public.workouts (
  user_id      uuid not null references auth.users (id) on delete cascade default auth.uid(),
  sync_uuid    text not null,
  done_on      date not null,
  kind         text not null,
  duration_min integer not null check (duration_min > 0),
  effort       text not null check (effort in ('easy', 'moderate', 'hard')),
  kcal_burned  integer check (kcal_burned is null or kcal_burned >= 0),
  note         text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  primary key (user_id, sync_uuid)
);

create index if not exists workouts_user_done_on on public.workouts (user_id, done_on);

alter table public.workouts enable row level security;

drop policy if exists "own workouts" on public.workouts;
create policy "own workouts" on public.workouts
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

drop trigger if exists t_workouts_updated on public.workouts;
create trigger t_workouts_updated before update on public.workouts
  for each row execute function public.set_updated_at();
