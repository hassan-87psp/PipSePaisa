(()=>{'use strict';
const ID='historycoverage',nav=document.getElementById('psp-history-nav'),page=document.getElementById('page-'+ID);
if(!nav||!page)return;
const status=page.querySelector('[data-status]'),metrics=page.querySelector('[data-metrics]'),body=page.querySelector('tbody'),refresh=page.querySelector('[data-refresh]'),extra=page.querySelector('[data-extra]');
let generation=0,authorized=false,client=null;
const fmt=v=>Number.isSafeInteger(v)&&v>=0?v.toLocaleString('en-US'):'Unavailable';
const date=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))?new Date(v).toISOString().replace('T',' ').replace('.000Z',' UTC'):'Unavailable';
const bytes=v=>Number.isSafeInteger(v)&&v>=0?(v/1048576).toFixed(2)+' MiB':'Unavailable';
const label=v=>typeof v==='string'&&v.length?v:'Unavailable';
function clear(msg){metrics.replaceChildren();body.replaceChildren();extra.replaceChildren();status.textContent=msg;}
function revoke(){generation++;authorized=false;nav.hidden=true;refresh.disabled=true;clear('Owner authorization required.');if(page.classList.contains('active')){page.classList.remove('active');document.getElementById('page-dashboard')?.classList.add('active');}}
async function gate(c){const r=await c.rpc('psp_private_chart_access_v1');return !r.error&&r.data===true;}
function metric(title,value){const box=document.createElement('div');box.className='stat-card';const h=document.createElement('div');h.className='stat-label';h.textContent=title;const v=document.createElement('div');v.className='stat-value';v.textContent=value;box.append(h,v);metrics.append(box);}
function render(d){if(!d||d.scope!=='legacy-private-archives'||!Array.isArray(d.coverage)||d.coverage.length>1000)throw Error('Invalid snapshot');
clear('Snapshot: '+date(d.captured_at)+' · cached up to 60 seconds');
for(const [k,v] of [['Gold candles',fmt(d.gold)],['All archived candles',fmt(d.total)],['Observed today (UTC)',fmt(d.observed_today)],['Collector health',fmt(d.ok_series)+' / '+fmt(d.enabled_series)],['Archive storage',bytes(d.archive_bytes)],['Database storage',bytes(d.database_bytes)],['Collector row limit',fmt(d.configured_collector_row_limit)],['Collector size limit',bytes(d.configured_collector_database_byte_limit)],['Isolated tested capacity',fmt(d.tested_isolated_capacity)],['Unknown upstream',fmt(d.unknown_upstream)],['Invalid rows',fmt(d.invalid_rows)],['Earliest candle',date(d.first_candle)],['Latest candle',date(d.last_candle)]])metric(k,v);
for(const s of d.coverage){const tr=document.createElement('tr');for(const val of [label(s.symbol),label(s.interval_key),fmt(s.candles),date(s.first_candle),date(s.last_candle),date(s.last_result_at),label(s.last_status),label(s.collection_provider),Array.isArray(s.upstream_sources)?s.upstream_sources.join(', '):'Unavailable',label(s.price_basis),label(s.rights_state),label(s.gap_state)]){const td=document.createElement('td');td.textContent=val;tr.append(td);}body.append(tr);}
for(const [title,value] of [['Recovery registry',d.recovery],['Imports',d.imports]]){const p=document.createElement('p');p.textContent=title+': '+label(value?.state)+(value?.state==='registry-present'?(title==='Imports'?' · Staging '+fmt(value.staging)+' · Committed '+fmt(value.committed)+' · Cancelled '+fmt(value.cancelled):' · Pending '+fmt(value.pending)+' · Recovered '+fmt(value.recovered)+' · Terminal '+fmt(value.terminal)):'');extra.append(p);}
}
async function load(){const n=++generation;refresh.disabled=true;clear('Checking owner authorization…');try{if(!client||!await gate(client)){if(n===generation)revoke();return;}if(n!==generation)return;const r=await client.rpc('psp_history_coverage_v1');if(n!==generation)return;if(r.error){clear('Coverage service unavailable or not activated. No counts assumed.');return;}render(r.data);}catch{if(n===generation)clear('Coverage unavailable. No counts assumed.');}finally{if(n===generation&&authorized)refresh.disabled=false;}}
async function init(){const c=window.adminSb;if(!c?.rpc||!c.auth)return;const n=++generation;try{const allowed=await gate(c);if(n!==generation)return;if(!allowed){revoke();return;}if(client!==c){client=c;c.auth.onAuthStateChange?.((event)=>{if(event==='SIGNED_OUT')revoke();else if(event==='SIGNED_IN'||event==='TOKEN_REFRESHED'){queueMicrotask(()=>{revoke();void init();});}});}authorized=true;nav.hidden=false;refresh.disabled=false;}catch{if(n===generation)revoke();}}
nav.addEventListener('click',()=>{if(!authorized)return;window.showPage(ID,nav);const h=document.getElementById('pageTitle'),s=document.getElementById('pageSubtitle');if(h)h.textContent='Historical Coverage';if(s)s.textContent='Private archive monitoring';void load();});
refresh.addEventListener('click',()=>{if(authorized)void load();});
window.addEventListener('psp-admin-auth-ready',()=>void init());
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&authorized&&page.classList.contains('active'))void load();});
window.addEventListener('pagehide',revoke);
if(window.adminSb)void init();
})();