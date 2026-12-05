-- Staged migration: separate Pine sources; no public or staff read policy.
begin;
create table public.psp_private_pine_scripts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  source text not null check (octet_length(source) between 1 and 65536),
  pine_version smallint not null check (pine_version in (5,6)),
  display_settings jsonb not null default '{"lineColor":"#f59e0b","lineWidth":2}'::jsonb check (jsonb_typeof(display_settings)='object' and display_settings ?& array['lineColor','lineWidth'] and (display_settings->>'lineColor') ~ '^#[0-9a-fA-F]{6} not null default false,
  updated_at timestamptz not null default now()
);
create index psp_private_pine_scripts_owner_idx on public.psp_private_pine_scripts(user_id,updated_at desc);
alter table public.psp_private_pine_scripts enable row level security;
revoke all on public.psp_private_pine_scripts from public, anon, authenticated;
grant select,insert,update,delete on public.psp_private_pine_scripts to authenticated;
create policy private_pine_owner on public.psp_private_pine_scripts for all to authenticated
  using (user_id=(select auth.uid()) and coalesce((select auth.jwt())->>'is_anonymous','false')='false')
  with check (user_id=(select auth.uid()) and coalesce((select auth.jwt())->>'is_anonymous','false')='false');
commit;
 and jsonb_typeof(display_settings->'lineWidth')='number' and (display_settings->>'lineWidth') in ('1','2','3','4')),
  enabled boolean not null default false,
  updated_at timestamptz not null default now()
);
create index psp_private_pine_scripts_owner_idx on public.psp_private_pine_scripts(user_id,updated_at desc);
alter table public.psp_private_pine_scripts enable row level security;
revoke all on public.psp_private_pine_scripts from public, anon, authenticated;
grant select,insert,update,delete on public.psp_private_pine_scripts to authenticated;
create policy private_pine_owner on public.psp_private_pine_scripts for all to authenticated
  using (user_id=(select auth.uid()) and coalesce((select auth.jwt())->>'is_anonymous','false')='false')
  with check (user_id=(select auth.uid()) and coalesce((select auth.jwt())->>'is_anonymous','false')='false');
commit;
