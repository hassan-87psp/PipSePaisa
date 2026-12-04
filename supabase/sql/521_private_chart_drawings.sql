-- Staged only: authenticated owner-specific drawing workspaces.
begin;
create table public.psp_private_chart_drawings (
 user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
 symbol text not null check(symbol ~ '^[A-Z0-9._-]{1,32}$'),
 resolution text not null check(resolution in ('1','5','15','30','60','240','D')),
 drawings jsonb not null default '[]'::jsonb check(jsonb_typeof(drawings)='array' and jsonb_array_length(drawings)<=200 and octet_length(drawings::text)<=131072),
 updated_at timestamptz not null default now(),
 primary key(user_id,symbol,resolution)
);
alter table public.psp_private_chart_drawings enable row level security;
revoke all on public.psp_private_chart_drawings from public,anon,authenticated;
grant select,insert,update,delete on public.psp_private_chart_drawings to authenticated;
create policy private_chart_drawings_owner on public.psp_private_chart_drawings for all to authenticated
 using(user_id=(select auth.uid()) and coalesce((select auth.jwt())->>'is_anonymous','false')='false')
 with check(user_id=(select auth.uid()) and coalesce((select auth.jwt())->>'is_anonymous','false')='false');
commit;
