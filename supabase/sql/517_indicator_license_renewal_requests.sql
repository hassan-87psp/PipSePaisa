-- Applied migration 20261201051206
create table public.ea_indicator_renewal_requests (
 id uuid primary key default gen_random_uuid(),
 request_id uuid not null references public.ea_indicator_requests(id) on delete cascade,
 user_id uuid not null,
 license_expires_at timestamptz not null,
 status text not null default 'pending' check (status in ('pending','fulfilled','rejected')),
 created_at timestamptz not null default now(),
 resolved_at timestamptz
);
create unique index ea_indicator_one_pending_renewal on public.ea_indicator_renewal_requests(request_id) where status='pending';
create index ea_indicator_renewal_request_idx on public.ea_indicator_renewal_requests(request_id);
create index ea_indicator_renewal_user_idx on public.ea_indicator_renewal_requests(user_id);
alter table public.ea_indicator_renewal_requests enable row level security;
revoke all on public.ea_indicator_renewal_requests from public, anon, authenticated;
grant select on public.ea_indicator_renewal_requests to authenticated;
grant insert(request_id,user_id,license_expires_at) on public.ea_indicator_renewal_requests to authenticated;
grant update(status,resolved_at) on public.ea_indicator_renewal_requests to authenticated;
create policy eai_renewal_read on public.ea_indicator_renewal_requests for select to authenticated using (user_id=(select auth.uid()) or (select public.psp_eai_is_admin()));
create policy eai_renewal_insert on public.ea_indicator_renewal_requests for insert to authenticated with check (
 user_id=(select auth.uid()) and status='pending' and resolved_at is null and exists (
 select 1 from public.ea_indicator_requests r where r.id=request_id and r.user_id=(select auth.uid()) and r.status in ('ready','downloaded') and r.license_expires_at=ea_indicator_renewal_requests.license_expires_at and r.license_expires_at<=now()+interval '48 hours'
 ));
create policy eai_renewal_admin_update on public.ea_indicator_renewal_requests for update to authenticated using ((select public.psp_eai_is_admin())) with check ((select public.psp_eai_is_admin()));
create function public.psp_eai_resolve_renewal_v546() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if not coalesce(public.psp_eai_is_admin(),false) then return new; end if;
 if new.status='rejected' and old.status is distinct from new.status then
  update public.ea_indicator_renewal_requests set status='rejected',resolved_at=now() where request_id=new.id and status='pending';
 elsif new.status='ready' and new.licensed_file_path is not null and new.licensed_file_path is distinct from old.licensed_file_path and new.license_expires_at>now() then
  update public.ea_indicator_renewal_requests set status='fulfilled',resolved_at=now() where request_id=new.id and status='pending' and new.license_expires_at>license_expires_at;
 end if;
 return new;
end; $$;
revoke all on function public.psp_eai_resolve_renewal_v546() from public,anon,authenticated;
create trigger psp_eai_resolve_renewal_v546 after update of status,licensed_file_path,license_expires_at on public.ea_indicator_requests for each row execute function public.psp_eai_resolve_renewal_v546();

