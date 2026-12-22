-- Persistent email library, immutable campaign content, and durable queue worker.
create table if not exists public.email_templates (
 id uuid primary key default gen_random_uuid(),
 name text not null check (length(name) between 1 and 120),
 subject text not null check (length(subject) between 1 and 180),
 html text not null check (length(html) between 1 and 100000),
 plain_text text not null check (length(plain_text) between 1 and 15000),
 cta_url text not null check (cta_url ~ '^https://'),
 archived boolean not null default false,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 created_by uuid references auth.users(id) on delete set null
);
alter table public.email_templates enable row level security;
revoke all on public.email_templates from public, anon, authenticated;
grant select, insert, update on public.email_templates to service_role;
alter table public.email_campaigns add column if not exists template_html text;
alter table public.email_campaigns add column if not exists template_plain_text text;
alter table public.email_campaigns add column if not exists auto_send boolean not null default false;
alter table public.email_campaigns add column if not exists queue_ready boolean not null default false;
alter table public.email_campaign_recipients add column if not exists processing_started_at timestamptz;
create index if not exists email_campaign_queue_claim_idx on public.email_campaign_recipients(campaign_id,status,created_at);
create table if not exists public.email_campaign_worker_config (id boolean primary key default true check(id), worker_token text not null);
alter table public.email_campaign_worker_config enable row level security;
revoke all on public.email_campaign_worker_config from public, anon, authenticated;
grant select on public.email_campaign_worker_config to service_role;
insert into public.email_campaign_worker_config(id,worker_token) values(true,gen_random_uuid()::text||gen_random_uuid()::text) on conflict(id) do nothing;
create or replace function public.claim_email_campaign_batch(p_campaign uuid,p_limit integer)
returns setof public.email_campaign_recipients language sql security invoker set search_path = '' as $$
 update public.email_campaign_recipients r set status='processing',processing_started_at=now()
 where r.id in (
  select q.id from public.email_campaign_recipients q
  where q.campaign_id=p_campaign and q.status='pending'
  order by q.created_at,q.id limit greatest(1,least(p_limit,25)) for update skip locked
 ) returning r.*;
$$;
revoke all on function public.claim_email_campaign_batch(uuid,integer) from public,anon,authenticated;
grant execute on function public.claim_email_campaign_batch(uuid,integer) to service_role;
-- Schedule only explicitly queued new campaigns; old campaigns are never picked up.
select cron.schedule('psp-email-template-queue-worker','* * * * *',$cron$
 select net.http_post(
 url := 'https://etfolhinohgmskbfjoyh.supabase.co/functions/v1/send-campaign-email',
 headers := jsonb_build_object('Content-Type','application/json','x-campaign-worker-key',c.worker_token),
 body := jsonb_build_object('action','worker_tick'),
 timeout_milliseconds := 55000
 ) from public.email_campaign_worker_config c
 where exists(select 1 from public.email_campaigns where auto_send and queue_ready and status in ('queued','sending'));
$cron$);

insert into public.email_templates(name,subject,html,plain_text,cta_url)
select 'Dott Plus — Free Gold Signals','Free Gold Signals — Reconnect with PipSePaisa', $dott$<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="x-apple-disable-message-reformatting">
<title>Free Gold signals — Join PipSePaisa on Dott Plus</title>
<style>
body,table,td,a{-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%}table,td{mso-table-lspace:0pt;mso-table-rspace:0pt}img{border:0;outline:none;display:block;-ms-interpolation-mode:bicubic}body{margin:0!important;padding:0!important;width:100%!important}
@media only screen and (max-width:620px){
.outer{padding:8px!important}.shell{width:100%!important}.pad{padding-left:20px!important;padding-right:20px!important}.brand-logo{width:148px!important;height:auto!important}.dott-icon{width:25px!important;height:25px!important}.brand-name{font-size:14px!important}.hero-copy,.hero-photo{display:block!important;width:100%!important;box-sizing:border-box!important}.hero-copy{padding:27px 22px 6px!important}.hero-photo{padding:5px 22px 20px!important;text-align:center!important}.app-preview{width:220px!important;max-width:100%!important;margin:auto!important}.headline{font-size:38px!important;line-height:40px!important}.steps{padding:13px 5px!important}.steps-title{font-size:11px!important}.benefit-title{font-size:14px!important}.code{font-size:30px!important}.cta{display:block!important}.foot{padding:22px 20px!important}
}
</style>
</head>
<body style="margin:0;padding:0;background:#eef0f3;color:#172536;font-family:Arial,Helvetica,sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;mso-hide:all;">Reconnect with PipSePaisa. Access free Gold signals and market updates on Dott Plus with Mentor Code M995453.</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#eef0f3"><tr><td class="outer" align="center" style="padding:26px 10px;">
<!--[if mso]><table role="presentation" width="600" align="center"><tr><td><![endif]-->
<table role="presentation" class="shell" width="100%" cellspacing="0" cellpadding="0" bgcolor="#ffffff" style="width:100%;max-width:600px;border:1px solid #e1e6ec;border-radius:20px;overflow:hidden;">
<tr><td bgcolor="#000000" class="pad" style="background:#000000;padding:15px 24px;border-bottom:1px solid #24262a;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>
<td valign="middle"><img class="brand-logo" src="https://www.pipsepaisa.com/email-assets/psp-logo.jpg" alt="PipSePaisa — Grow With Us" width="183" style="width:183px;height:auto;max-width:100%;"></td>
<td valign="middle" align="center" style="padding:0 8px;font-size:17px;color:#7b7b7b;">&times;</td>
<td valign="middle" align="right"><table role="presentation" cellspacing="0" cellpadding="0"><tr><td style="padding-right:7px;"><img class="dott-icon" src="https://www.pipsepaisa.com/email-assets/dott-icon.png" width="30" height="30" alt="" style="width:30px;height:30px;border-radius:7px;"></td><td class="brand-name" style="font-size:17px;font-weight:bold;color:#fff;white-space:nowrap;">Dott <span style="color:#ffc548;">Plus</span></td></tr></table></td>
</tr></table></td></tr>
<tr><td bgcolor="#0c0d0f" style="background:#0c0d0f;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>
<td class="hero-copy" width="57%" valign="middle" style="padding:29px 0 29px 29px;">
<div style="font-size:11px;font-weight:bold;letter-spacing:1.7px;color:#fabc55;">JOIN OUR COMMUNITY</div>
<h1 class="headline" style="font-size:43px;line-height:45px;letter-spacing:-1.5px;margin:13px 0 14px;font-weight:800;color:#fff;">Free Gold<br><span style="color:#ffbd54;">Signals.</span></h1>
<p style="font-size:15px;line-height:22px;color:#cbd1d8;margin:0 0 19px;">Stay connected with PipSePaisa on Dott Plus.</p>
<table role="presentation" cellspacing="0" cellpadding="0"><tr><td bgcolor="#f4a630" align="center" style="border-radius:9px;background:#f4a630;background-image:linear-gradient(100deg,#ffca57,#ed8e21);"><a class="cta" href="{{cta_url}}" style="display:inline-block;color:#181716;font-size:14px;font-weight:bold;text-decoration:none;padding:14px 17px;">Get the free app &nbsp;&#8594;</a></td></tr></table>
<div style="font-size:12px;line-height:17px;color:#b9bfc8;margin-top:12px;">Mentor Code: <strong style="color:#fff;">M995453</strong></div>
</td>
<td class="hero-photo" width="43%" valign="middle" align="center" style="padding:12px 15px 13px 5px;"><img class="app-preview" src="https://www.pipsepaisa.com/email-assets/dott-app-preview.jpg" alt="Dott Plus app preview" width="239" style="width:239px;height:auto;max-width:100%;border-radius:12px;"></td>
</tr></table>
</td></tr>
<tr><td class="pad" style="padding:25px 29px 12px;">
<div style="font-size:12px;font-weight:bold;color:#b46a20;letter-spacing:.8px;margin-bottom:8px;">BACK TO THE COMMUNITY</div>
<h2 style="font-size:22px;line-height:28px;letter-spacing:-.35px;margin:0 0 9px;color:#172536;">Let's stay connected.</h2>
<p style="font-size:14px;line-height:23px;color:#586679;margin:0;">Whether you've completed a PipSePaisa course or haven't been active lately, reconnect with us and continue learning alongside the PipSePaisa community.</p>
</td></tr>
<tr><td class="pad" style="padding:7px 29px 23px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e2e6e9;border-radius:13px;background:#fbfcfd;">
<tr><td width="46" valign="middle" align="center" style="font-size:19px;font-weight:bold;color:#bd6d1a;padding:13px 2px;">&#10003;</td><td style="padding:13px 12px 13px 0;border-bottom:1px solid #e5e8ed;"><div class="benefit-title" style="font-size:15px;font-weight:bold;color:#18283a;">Free trading signals</div><div style="font-size:12px;line-height:17px;color:#627084;margin-top:3px;">Gold trade setups shared by PipSePaisa.</div></td></tr>
<tr><td width="46" valign="middle" align="center" style="font-size:19px;font-weight:bold;color:#bd6d1a;padding:13px 2px;">&#10003;</td><td style="padding:13px 12px 13px 0;border-bottom:1px solid #e5e8ed;"><div class="benefit-title" style="font-size:15px;font-weight:bold;color:#18283a;">Market updates &amp; insights</div><div style="font-size:12px;line-height:17px;color:#627084;margin-top:3px;">Keep up with analysis and learning.</div></td></tr>
<tr><td width="46" valign="middle" align="center" style="font-size:19px;font-weight:bold;color:#bd6d1a;padding:13px 2px;">&#10003;</td><td style="padding:13px 12px 13px 0;"><div class="benefit-title" style="font-size:15px;font-weight:bold;color:#18283a;">Trading discussions</div><div style="font-size:12px;line-height:17px;color:#627084;margin-top:3px;">Share ideas with fellow traders.</div></td></tr>
</table>
</td></tr>
<tr><td class="pad" style="padding:0 29px 26px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#fff5e7" style="background:#fff5e7;border:1px solid #efddc4;border-radius:14px;"><tr><td align="center" style="padding:21px 14px 19px;">
<div style="font-size:11px;letter-spacing:1.5px;font-weight:bold;color:#8b581f;">PIPSEPAISA MENTOR CODE</div>
<div class="code" style="font-size:34px;line-height:40px;letter-spacing:3px;font-weight:bold;color:#172536;margin:7px 0 14px;">M995453</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-top:1px solid #ebd8bc;border-bottom:1px solid #ebd8bc;"><tr>
<td class="steps" width="33%" align="center" style="padding:13px 4px;border-right:1px solid #ebd8bc;"><div style="font-size:11px;color:#a15b19;font-weight:bold;">1</div><div class="steps-title" style="font-size:12px;font-weight:bold;color:#243447;margin-top:4px;">Download app</div></td>
<td class="steps" width="34%" align="center" style="padding:13px 4px;border-right:1px solid #ebd8bc;"><div style="font-size:11px;color:#a15b19;font-weight:bold;">2</div><div class="steps-title" style="font-size:12px;font-weight:bold;color:#243447;margin-top:4px;">Enter code</div></td>
<td class="steps" width="33%" align="center" style="padding:13px 4px;"><div style="font-size:11px;color:#a15b19;font-weight:bold;">3</div><div class="steps-title" style="font-size:12px;font-weight:bold;color:#243447;margin-top:4px;">Join community</div></td>
</tr></table>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-top:15px;"><tr><td bgcolor="#f4a630" align="center" style="border-radius:9px;"><a class="cta" href="{{cta_url}}" style="display:inline-block;padding:15px 18px;color:#181716;font-weight:bold;font-size:15px;text-decoration:none;">Download Dott Plus on Google Play &nbsp;&#8594;</a></td></tr></table>
</td></tr></table>
</td></tr>
<tr><td class="foot" bgcolor="#f3f5f7" align="center" style="padding:21px 29px 23px;border-top:1px solid #e4e9ed;">
<div style="font-size:14px;color:#243447;font-weight:bold;">PipSePaisa</div>
<div style="font-size:11px;color:#6c7886;margin:5px 0 12px;">Grow With Us</div>
<div style="font-size:12px;line-height:19px;"><a href="https://www.pipsepaisa.com/" style="color:#536173;text-decoration:underline;">Visit website</a>&nbsp;&nbsp;&middot;&nbsp;&nbsp;<a href="{{unsubscribe_url}}" style="color:#536173;text-decoration:underline;">Unsubscribe</a></div>
<p style="font-size:10px;line-height:15px;color:#687585;margin:12px 0 0;">Trading involves risk. Signals and market insights are educational and do not guarantee results. You are receiving this email because you registered with PipSePaisa. © 2026 PipSePaisa.</p>
</td></tr>
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr></table>
</body></html>$dott$, 'Hi {{first_name}}, reconnect with PipSePaisa on Dott Plus. Free Gold signals, market updates and trading community discussions. Download the app: {{cta_url}}. Mentor Code M995453. Trading involves risk; results are not guaranteed. {{unsubscribe_url}}', 'https://play.google.com/store/apps/details?id=com.zentro.dottplus'
where not exists(select 1 from public.email_templates where name='Dott Plus — Free Gold Signals');
