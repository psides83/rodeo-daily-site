-- Run in the existing project's SQL editor. Only the server service role can access this table.
create table if not exists public.fantasy_nfr_leagues (
  id text primary key,
  revision integer not null default 0,
  state jsonb not null default '{"roster":[],"teams":[],"locked":false}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.fantasy_nfr_leagues enable row level security;
revoke all on public.fantasy_nfr_leagues from anon, authenticated;
grant select, insert, update on public.fantasy_nfr_leagues to service_role;
insert into public.fantasy_nfr_leagues(id) values ('nfr-2026') on conflict do nothing;
