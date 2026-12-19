-- Staged schema for account-private chart layouts and indicator definitions.
-- Do not deploy until the Advanced Charts licensing and data-feed integration is accepted.
begin;
create table public.psp_chart_layouts (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  symbol text not null check (char_length(symbol) between 1 and 80),
  resolution text not null check (char_length(resolution) between 1 and 20),
  state jsonb not null check (jsonb_typeof(state) = 'object' and octet_length(state::text) <= 2097152),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
create table public.psp_chart_indicators (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  language text not null check (language = 'javascript'),
  source text not null check (octet_length(source) between 1 and 65536),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
alter table public.psp_chart_layouts enable row level security;
alter table public.psp_chart_indicators enable row level security;
revoke all on public.psp_chart_layouts, public.psp_chart_indicators from public, anon, authenticated;
grant select, insert, update, delete on public.psp_chart_layouts, public.psp_chart_indicators to authenticated;
create policy chart_layout_owner on public.psp_chart_layouts
  for all to authenticated
  using (user_id = (select auth.uid()) and coalesce((select auth.jwt())->>'is_anonymous','false') = 'false')
  with check (user_id = (select auth.uid()) and coalesce((select auth.jwt())->>'is_anonymous','false') = 'false');
create policy chart_indicator_owner on public.psp_chart_indicators
  for all to authenticated
  using (user_id = (select auth.uid()) and coalesce((select auth.jwt())->>'is_anonymous','false') = 'false')
  with check (user_id = (select auth.uid()) and coalesce((select auth.jwt())->>'is_anonymous','false') = 'false');
commit;
