-- Preserve former per-timeframe records as legacy backup; canonical book is resolution '1'.
-- Only the configured owner is affected; existing other-user data is not deleted.
begin;
lock table public.psp_private_chart_drawings in share row exclusive mode;
do $$
begin
 if (select count(*) from psp_chart_security.owner_config) <> 1 then raise exception 'Exactly one configured owner required'; end if;
 if exists(select 1 from public.psp_private_chart_drawings d join psp_chart_security.owner_config c on c.user_id=d.user_id cross join lateral jsonb_array_elements(d.drawings) j where j->>'id' is null) then raise exception 'Invalid legacy drawing identity'; end if;
 if exists(select 1 from public.psp_private_chart_drawings d join psp_chart_security.owner_config c on c.user_id=d.user_id cross join lateral jsonb_array_elements(d.drawings) j group by d.symbol,j->>'id' having count(distinct j)>1) then raise exception 'Conflicting legacy drawing identities'; end if;
end $$;
with entries as (
 select d.user_id,d.symbol,d.resolution,j.value as drawing,j.ordinality as pos
 from public.psp_private_chart_drawings d join psp_chart_security.owner_config c on c.user_id=d.user_id
 cross join lateral jsonb_array_elements(d.drawings) with ordinality j
), unique_entries as (
 select distinct on(user_id,symbol,drawing->>'id') user_id,symbol,resolution,drawing,pos from entries
 order by user_id,symbol,drawing->>'id',case when resolution='1' then 0 else 1 end,resolution,pos
), merged as (
 select user_id,symbol,jsonb_agg(drawing order by case when resolution='1' then 0 else 1 end,resolution,pos,drawing->>'id') as drawings from unique_entries group by user_id,symbol
)
insert into public.psp_private_chart_drawings(user_id,symbol,resolution,drawings)
select user_id,symbol,'1',drawings from merged
on conflict(user_id,symbol,resolution) do update set drawings=excluded.drawings,updated_at=now();
create policy private_chart_owner_active_session on public.psp_private_chart_drawings as restrictive for all to authenticated
using((select psp_chart_security.is_owner_session())) with check((select psp_chart_security.is_owner_session()));
create policy private_pine_owner_active_session on public.psp_private_pine_scripts as restrictive for all to authenticated
using((select psp_chart_security.is_owner_session())) with check((select psp_chart_security.is_owner_session()));
commit;
