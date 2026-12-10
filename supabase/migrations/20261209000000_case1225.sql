-- =====================================================================
-- CASE 1225 — database schema
--
-- Security model (read this first):
--   * The browser NEVER reads or writes these tables directly.
--   * Every read and write goes through the `case-api` Edge Function, which
--     authenticates the caller (Supabase Auth JWT), applies the game engine,
--     and returns a role-specific VIEW with secrets stripped server-side.
--   * Row Level Security is ENABLED on every table with NO policies for the
--     `anon` and `authenticated` roles => direct PostgREST access is denied.
--     Only the service role (inside the Edge Function) can touch the data.
--   * Realtime: the function broadcasts a data-free "changed" ping on the
--     public broadcast topic `case1225`; clients then re-fetch their own view.
--     No case data ever travels over the realtime channel.
-- =====================================================================

create extension if not exists pgcrypto;

-- The authoritative case document (single row). Versioned for optimistic
-- concurrency: every write is a compare-and-swap on `version`.
create table if not exists public.case_state (
  id          smallint primary key default 1 check (id = 1),
  doc         jsonb      not null,
  version     bigint     not null default 1,
  updated_at  timestamptz not null default now()
);

-- Uploaded evidence images / suspect photos (data URLs, resized client-side).
-- Served only through the Edge Function after an access check.
create table if not exists public.case_assets (
  id          uuid primary key default gen_random_uuid(),
  data        text not null,
  created_at  timestamptz not null default now()
);

-- Player heartbeats for the admin "online" indicator.
create table if not exists public.player_presence (
  player_id   text primary key,
  last_seen   timestamptz not null default now()
);

-- Durable, append-only copy of every administrative action.
create table if not exists public.admin_audit_logs (
  id          uuid primary key default gen_random_uuid(),
  at          timestamptz not null default now(),
  actor       text not null,
  action      text not null,
  detail      text not null default ''
);
create index if not exists admin_audit_logs_at_idx on public.admin_audit_logs (at desc);

-- ---------------------------------------------------------------------
-- Row Level Security: deny-by-default for all client roles.
-- ---------------------------------------------------------------------
alter table public.case_state        enable row level security;
alter table public.case_assets       enable row level security;
alter table public.player_presence   enable row level security;
alter table public.admin_audit_logs  enable row level security;

alter table public.case_state        force row level security;
alter table public.case_assets       force row level security;
alter table public.player_presence   force row level security;
alter table public.admin_audit_logs  force row level security;

revoke all on public.case_state, public.case_assets, public.player_presence, public.admin_audit_logs from anon, authenticated;

-- Explicit restrictive policies (documentation + defence in depth): nothing is
-- visible to anon/authenticated even if a permissive policy is added by mistake.
do $$
declare t text;
begin
  foreach t in array array['case_state','case_assets','player_presence','admin_audit_logs'] loop
    execute format('drop policy if exists deny_clients on public.%I', t);
    execute format('create policy deny_clients on public.%I as restrictive for all to anon, authenticated using (false) with check (false)', t);
  end loop;
end $$;
