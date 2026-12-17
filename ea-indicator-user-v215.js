/* PipSePaisa V215 — EA & Indicator user marketplace + per-user licensed delivery */
(function(){
'use strict';
if(window.__PSP_EAI_USER_V215__)return;window.__PSP_EAI_USER_V215__=true;
const state={type:'all',access:'all',products:[],requests:[],selected:null};
const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const db=()=>{try{return window.sb||null}catch(_){return null}};

function licensedDownloadName(r){
 const title=String(r?.ea_indicator_products?.title||'PipSePaisa Indicator')
  .replace(/\s*[-–—|]?\s*MT[45](?:\s+Indicator)?\s*$/i,'').trim();
 const indicator=title.replace(/[^A-Za-z0-9+_-]+/g,'_').replace(/_+/g,'_').replace(/^_+|_+$/g,'').slice(0,90)||'PipSePaisa_Indicator';
 const account=String(r?.licensed_account_id||r?.trading_account_id||'').replace(/[^0-9]/g,'')||'Account';
 const stored=String(r?.licensed_file_name||r?.licensed_file_path||'');
 const extension=stored.match(/\.(ex4|ex5|zip)(?:$|[?#])/i)?.[1]?.toLowerCase()||
  (String(r?.ea_indicator_products?.platform||'MT5').toUpperCase()==='MT4'?'ex4':'ex5');
 return indicator+'_'+account+'.'+extension;
}
window.PSPEAILicensedDownloadName=licensedDownloadName;
// Download inside the same page using an authenticated private Storage Blob.
async function saveLicensedFile(c,r){
 const result=await c.storage.from('ea-indicator-licensed').download(r.licensed_file_path);
 if(result.error)throw result.error;
 if(!result.data)throw new Error('Private licensed file was not returned.');
 const blobUrl=URL.createObjectURL(result.data);
 const link=document.createElement('a');
 link.href=blobUrl;
 link.download=licensedDownloadName(r);
 link.style.display='none';
 document.body.appendChild(link);
 try{link.click()}finally{
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(blobUrl),60000);
 }
 return true;
}
// Expose the authenticated same-page downloader to the premium wrapper below.
window.PSPEAISaveLicensedFile=saveLicensedFile;
function licenseRemaining(expires,at=Date.now()){
 const time=Date.parse(expires||'');
 if(!Number.isFinite(time))return 'Expiry date unavailable';
 const delta=time-at;
 if(delta<=0)return 'Expired';
 const days=Math.floor(delta/86400000),hours=Math.floor((delta%86400000)/3600000);
 const minutes=Math.floor((delta%3600000)/60000),seconds=Math.floor((delta%60000)/1000);
 return days+'d '+String(hours).padStart(2,'0')+'h '+String(minutes).padStart(2,'0')+'m '+String(seconds).padStart(2,'0')+'s';
}
function renewalEligible(r,at=Date.now()){const expiry=Date.parse(r?.license_expires_at||'');return ['ready','downloaded'].includes(r?.status)&&Number.isFinite(expiry)&&expiry-at<=48*3600000;}
function renewalPending(r){return !!r?.ea_indicator_renewal_requests?.some(x=>x.status==='pending');}
function renewalButton(r){if(!r||!['ready','downloaded'].includes(r.status)||!Number.isFinite(Date.parse(r.license_expires_at||'')))return '';const pending=renewalPending(r);return '<button type="button" class="eai-renew-file" data-eai-renew-id="'+esc(r.id)+'" data-eai-renew-expiry="'+esc(r.license_expires_at)+'" '+(pending?'disabled':renewalEligible(r)?'':'hidden')+' onclick="event.stopPropagation();PSPEAIndicator.requestNewFile(this.dataset.eaiRenewId)">'+(pending?'Renewal Requested — Under Review':'Request New File')+'</button>';}
function refreshLicenseClocks(){
 document.querySelectorAll('[data-eai-renew-expiry]').forEach(el=>{if(!el.disabled)el.hidden=Date.parse(el.dataset.eaiRenewExpiry)-Date.now()>48*3600000;});
 document.querySelectorAll('[data-eai-license-expiry]').forEach(el=>{
  el.textContent=licenseRemaining(el.dataset.eaiLicenseExpiry);
  el.classList.toggle('expired',el.textContent==='Expired');
 });
}
if(!window.__PSP_EAI_LIVE_CLOCK_V521__){
 window.__PSP_EAI_LIVE_CLOCK_V521__=true;
 window.setInterval(refreshLicenseClocks,1000);
}


const slug=s=>String(s||'').toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,90);
function toast(msg,type='ok'){try{window.pipToast?.(msg,type)}catch(_){alert(msg)}}
async function user(){const c=db();if(!c)return null;try{return (await c.auth.getUser()).data?.user||null}catch(_){return null}}
function statusLabel(s){return ({pending:'Pending Review',under_review:'Under Review',approved:'Approved',rejected:'Rejected',license_preparing:'License Preparing',ready:'Ready to Download',downloaded:'Downloaded'})[s]||s;}
function addCss(){if(document.getElementById('psp-eai-user-css'))return;const st=document.createElement('style');st.id='psp-eai-user-css';st.textContent=`
#page-eaindicator{--eai-o:#FB9201;--eai-green:#10b981;--eai-surface:var(--bg-main,#f4eee2);--eai-ink:var(--text-primary,#0f172a)}
#sidebar .menu .menu-item[data-page="eaindicator"]{background:linear-gradient(135deg,#f6a609,#df7600)!important;border:1px solid #d97706!important;color:#111827!important;font-weight:900!important;box-shadow:0 12px 26px rgba(217,119,6,.22)!important}
#sidebar .menu .menu-item[data-page="eaindicator"] .menu-icon{color:#111827!important}
#sidebar .menu .menu-item[data-page="eaindicator"]:hover{transform:translateX(2px)!important;background:linear-gradient(135deg,#ffb41f,#e77d00)!important}
#sidebar .menu .menu-item[data-page="eaindicator"].active{background:linear-gradient(135deg,#e98700,#c96200)!important;color:#fff!important;border-color:#c96200!important;box-shadow:0 16px 34px rgba(198,98,0,.3)!important}
#sidebar .menu .menu-item[data-page="eaindicator"].active .menu-icon{color:inherit!important}.eai-hero{border:1px solid var(--border);background:linear-gradient(135deg,var(--bg-card),color-mix(in srgb,var(--eai-o) 8%,var(--bg-card)));border-radius:20px;padding:20px;margin-bottom:16px}.eai-hero h2{margin:0 0 6px;font-size:22px}.eai-sub{color:var(--text-muted);font-size:11px;line-height:1.55}.eai-toolbar{display:flex;gap:10px;flex-wrap:wrap;justify-content:space-between;align-items:center;margin-top:15px}.eai-tabs{display:flex;gap:7px;flex-wrap:wrap}.eai-chip{border:1px solid var(--border);background:var(--bg-elevated);color:var(--text-muted);padding:8px 13px;border-radius:999px;font-size:10px;font-weight:850;cursor:pointer}.eai-chip.on{background:var(--eai-o);border-color:var(--eai-o);color:#111827}.eai-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:16px}.eai-card{border:1px solid var(--border);background:var(--bg-card);border-radius:18px;overflow:hidden;cursor:pointer;transition:transform .18s ease,box-shadow .18s ease,border-color .18s ease}.eai-card:hover{transform:translateY(-3px);border-color:color-mix(in srgb,var(--eai-o) 42%,var(--border));box-shadow:0 16px 38px rgba(0,0,0,.10)}.eai-cover{aspect-ratio:16/9;background:#05080d;display:flex;align-items:center;justify-content:center;overflow:hidden}.eai-cover img{width:100%;height:100%;object-fit:cover}.eai-cover span{font-size:46px}.eai-body{padding:14px}.eai-kicker{display:flex;justify-content:space-between;gap:8px;font-size:8px;text-transform:uppercase;font-weight:900;color:var(--text-muted)}.eai-title{font-size:15px;font-weight:950;margin:7px 0;color:var(--text)}.eai-desc{font-size:10px;line-height:1.55;color:var(--text-muted);min-height:32px}.eai-meta{display:flex;gap:6px;flex-wrap:wrap;margin-top:11px}.eai-tag{padding:4px 8px;border-radius:999px;background:rgba(251,146,1,.10);border:1px solid rgba(251,146,1,.26);color:var(--eai-o);font-size:8px;font-weight:900}.eai-tag.free{background:rgba(16,185,129,.10);border-color:rgba(16,185,129,.25);color:var(--eai-green)}.eai-request-list{margin-bottom:15px;border:1px solid var(--border);border-radius:16px;background:var(--bg-card);overflow:hidden}.eai-request-row{display:grid;grid-template-columns:1.5fr .9fr .8fr auto;gap:10px;align-items:center;padding:11px 13px;border-bottom:1px solid var(--border);font-size:10px}.eai-request-row:last-child{border-bottom:0}.eai-request-row b{font-size:11px}.eai-status{font-size:8px;font-weight:900;padding:5px 8px;border-radius:999px;background:rgba(251,146,1,.1);color:var(--eai-o);display:inline-flex}.eai-download{border:0;background:var(--eai-o);color:#101724;border-radius:9px;padding:8px 11px;font-size:9px;font-weight:900;cursor:pointer}
.eai-modalback{position:fixed;inset:0;background:rgba(4,9,18,.78);backdrop-filter:blur(7px);z-index:100500;display:flex;align-items:center;justify-content:center;padding:16px}.eai-modal{width:min(1180px,97vw);max-height:94vh;overflow:auto;border:1px solid var(--border);background:var(--bg-main,#f4eee2);color:var(--text-primary,#0f172a);border-radius:22px;box-shadow:0 32px 100px rgba(0,0,0,.36)}.eai-mhead{display:flex;justify-content:space-between;gap:15px;padding:17px 20px;border-bottom:1px solid var(--border);position:sticky;top:0;background:color-mix(in srgb,var(--bg-card) 95%,transparent);backdrop-filter:blur(12px);z-index:6}.eai-mhead-title{font-size:13px;font-weight:950}.eai-x{width:36px;height:36px;border:1px solid var(--border);background:var(--bg-elevated);color:var(--text-primary,#0f172a);border-radius:11px;cursor:pointer;font-size:18px}.eai-product-shell{display:grid;grid-template-columns:minmax(0,1fr) 310px;gap:18px;padding:18px;background:var(--bg-main,#f4eee2)}.eai-maincol{min-width:0}.eai-sidecard{position:sticky;top:82px;align-self:start;border:1px solid var(--border);background:var(--bg-card);border-radius:18px;padding:16px;box-shadow:0 12px 34px rgba(0,0,0,.08)}.eai-sidecard h3{font-size:18px;margin:8px 0 5px}.eai-side-meta{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin:13px 0}.eai-side-meta div{border:1px solid var(--border);background:var(--bg-elevated);border-radius:10px;padding:9px}.eai-side-meta span{display:block;color:var(--text-muted);font-size:7px;text-transform:uppercase;font-weight:900}.eai-side-meta b{display:block;margin-top:3px;font-size:10px}.eai-price{font-size:25px;font-weight:950;color:var(--eai-green);margin:5px 0}.eai-license-note{font-size:9px;line-height:1.55;color:var(--text-muted);padding:10px;border-radius:10px;background:rgba(251,146,1,.08);border:1px solid rgba(251,146,1,.18)}.eai-request-btn{width:100%;margin-top:13px;border:0;background:linear-gradient(135deg,#ffc24f,#FB9201);color:#101724;padding:12px;border-radius:11px;font-weight:950;cursor:pointer}.eai-request-btn.secondary{background:var(--bg-elevated);color:var(--text-primary,#0f172a);border:1px solid var(--border)}
.eai-gallery-main{aspect-ratio:16/9;border-radius:17px;overflow:hidden;border:1px solid var(--border);background:#020406}.eai-gallery-main img{width:100%;height:100%;object-fit:contain;background:#020406}.eai-thumbs{display:flex;gap:8px;margin-top:9px;overflow:auto;padding-bottom:2px}.eai-thumb{width:100px;aspect-ratio:16/9;border:2px solid transparent;border-radius:9px;overflow:hidden;background:#05080d;cursor:pointer;flex:0 0 auto}.eai-thumb.on{border-color:var(--eai-o)}.eai-thumb img{width:100%;height:100%;object-fit:cover}.eai-product-top{margin:18px 2px 13px}.eai-product-top h2{font-size:25px;margin:7px 0 5px}.eai-caption{font-size:12px;line-height:1.6;color:var(--text-muted)}.eai-badges{display:flex;gap:7px;flex-wrap:wrap}.eai-badge{padding:5px 9px;border:1px solid var(--border);background:var(--bg-elevated);border-radius:999px;font-size:8px;font-weight:900}.eai-badge.orange{color:var(--eai-o);border-color:rgba(251,146,1,.3);background:rgba(251,146,1,.08)}.eai-badge.green{color:var(--eai-green);border-color:rgba(16,185,129,.28);background:rgba(16,185,129,.08)}.eai-detail-tabs{display:flex;gap:7px;overflow:auto;border-bottom:1px solid var(--border);padding:0 1px 10px;margin-top:16px}.eai-detail-tab{border:0;background:transparent;color:var(--text-muted);font-size:9px;font-weight:900;padding:8px 11px;border-radius:9px;white-space:nowrap;cursor:pointer}.eai-detail-tab.on{background:rgba(251,146,1,.12);color:var(--eai-o)}.eai-pane{display:none;padding:17px 2px 6px}.eai-pane.on{display:block}.eai-section{margin:0 0 22px}.eai-section h3{font-size:16px;margin:0 0 8px}.eai-section h4{font-size:12px;margin:14px 0 6px}.eai-text{font-size:11px;line-height:1.75;color:var(--text-muted);white-space:pre-line}.eai-list{display:grid;grid-template-columns:1fr 1fr;gap:8px;list-style:none;padding:0;margin:10px 0}.eai-list li{border:1px solid var(--border);background:var(--bg-card);border-radius:11px;padding:10px;font-size:10px;line-height:1.45;color:var(--text-muted)}.eai-list li:before{content:'✓';color:var(--eai-o);font-weight:950;margin-right:7px}.eai-modegrid{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.eai-info-card{border:1px solid var(--border);background:var(--bg-card);border-radius:13px;padding:12px}.eai-info-card b{font-size:11px}.eai-info-card p{font-size:9px;line-height:1.6;color:var(--text-muted);margin:6px 0 0}.eai-levels{display:grid;grid-template-columns:repeat(7,1fr);gap:6px}.eai-level{padding:10px 6px;border-radius:10px;text-align:center;border:1px solid var(--border);background:var(--bg-card)}.eai-level b{display:block;font-size:10px}.eai-level span{display:block;font-size:7px;color:var(--text-muted);margin-top:3px}.eai-level.res b{color:#ef4444}.eai-level.pp b{color:var(--eai-o)}.eai-level.sup b{color:#10b981}.eai-table{width:100%;border-collapse:collapse;font-size:10px}.eai-table th,.eai-table td{padding:9px;border-bottom:1px solid var(--border);text-align:left}.eai-table th{font-size:8px;text-transform:uppercase;color:var(--text-muted);background:var(--bg-elevated)}.eai-callout{border-left:3px solid var(--eai-o);background:rgba(251,146,1,.07);padding:11px 12px;border-radius:0 10px 10px 0;font-size:10px;line-height:1.65;color:var(--text-muted)}.eai-risk{border:1px solid rgba(239,68,68,.20);background:rgba(239,68,68,.05);border-radius:13px;padding:13px}.eai-risk h4{color:#ef4444}.eai-cta-band{margin-top:20px;padding:17px;border:1px solid rgba(251,146,1,.28);background:linear-gradient(135deg,rgba(251,146,1,.10),rgba(251,146,1,.03));border-radius:15px}.eai-cta-band b{font-size:15px}.eai-form{display:grid;grid-template-columns:1fr 1fr;gap:10px;padding:18px 20px}.eai-field label{display:block;font-size:8px;text-transform:uppercase;font-weight:900;color:var(--text-muted);margin-bottom:5px}.eai-field input,.eai-field textarea,.eai-field select{width:100%;box-sizing:border-box;padding:11px;border:1px solid var(--border);border-radius:10px;background:var(--bg-elevated);color:var(--text-primary,#0f172a);font:inherit;font-size:11px}.eai-wide{grid-column:1/-1}.eai-actions{grid-column:1/-1;display:flex;justify-content:flex-end;gap:8px;margin-top:4px}.eai-actions button{padding:10px 15px;border-radius:9px;font-size:10px;font-weight:900;cursor:pointer}.eai-primary{border:0;background:var(--eai-o);color:#111827}.eai-secondary{border:1px solid var(--border);background:var(--bg-card);color:var(--text)}

/* V522: distinctive blue license clocks on product cards and product details */
#page-eaindicator .eai-card-license-clock{margin-top:12px;display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 10px;border-radius:10px;background:#eaf4ff;border:1px solid #a9cdee;color:#135a9b;min-height:37px}
#page-eaindicator .eai-card-license-clock span{font-size:9px;font-weight:900;letter-spacing:.035em;line-height:1.3}
#page-eaindicator .eai-card-license-clock strong{font-size:12px;font-weight:950;font-variant-numeric:tabular-nums;white-space:nowrap;color:#0f4c85}
.eai-license-countdown{margin:12px 0;padding:13px;border:1px solid #9ac8ed;border-left:4px solid #1679c8;border-radius:11px;background:#ebf5ff;display:grid;gap:6px}
.eai-license-countdown .eai-clock-label{font-size:10px;font-weight:900;letter-spacing:.04em;color:#1764a1}
.eai-license-countdown strong{font-size:19px;font-weight:950;font-variant-numeric:tabular-nums;color:#0b4f89;letter-spacing:-.03em}
.eai-license-countdown small{font-size:10px;color:#47799c}
.eai-renew-file{display:block;width:100%;margin-top:9px;min-height:40px;padding:10px;border:1px solid #e58913;border-radius:9px;background:#F39522;color:#172033;font-weight:850;font-size:12px;cursor:pointer}.eai-renew-file[hidden]{display:none!important}.eai-renew-file:disabled{opacity:.65;cursor:default}
#page-eaindicator .eai-card-license-clock.expired,.eai-license-countdown:has(strong.expired){background:#fff0f0;border-color:#f0a6a6;color:#a82727}
#page-eaindicator .eai-card-license-clock.expired strong,.eai-license-countdown strong.expired{color:#ae2525}
@media(max-width:860px){.eai-product-shell{grid-template-columns:minmax(0,1fr)}.eai-sidecard{position:static;order:-1}.eai-modegrid{grid-template-columns:1fr}.eai-levels{grid-template-columns:repeat(4,1fr)}.eai-list{grid-template-columns:1fr}}
@media(max-width:760px){.eai-form{grid-template-columns:1fr}.eai-wide,.eai-actions{grid-column:auto}.eai-request-row{grid-template-columns:1fr auto}.eai-request-row .eai-hide-mobile{display:none}.eai-grid{grid-template-columns:1fr 1fr}.eai-hero{padding:15px}.eai-modalback{padding:7px}.eai-modal{width:100%;max-width:100%;max-height:96vh;border-radius:17px;overflow-x:hidden}.eai-product-shell{padding:12px}.eai-product-top h2{font-size:21px}}
@media(max-width:480px){.eai-grid{grid-template-columns:1fr}.eai-levels{grid-template-columns:repeat(2,1fr)}}
`;document.head.appendChild(st)}
function pageHtml(){return `<div class="eai-hero"><h2>EA &amp; Indicator</h2><div class="eai-sub">Professional PipSePaisa MT4/MT5 tools with private account-licensed delivery. Browse the product, review how it works, then request your own licensed build.</div><div class="eai-toolbar"><div class="eai-tabs" id="eaiTypeTabs"><button class="eai-chip on" data-v="all">All</button><button class="eai-chip" data-v="indicator">Indicators</button><button class="eai-chip" data-v="ea">EAs</button></div><div class="eai-tabs" id="eaiAccessTabs"><button class="eai-chip on" data-v="all">All</button><button class="eai-chip" data-v="free">Free</button><button class="eai-chip" data-v="paid">Paid</button></div></div></div><div id="eaiMyRequests"></div><div class="eai-grid" id="eaiProductGrid"><div class="card" style="padding:28px;text-align:center">Loading EA &amp; Indicator…</div></div>`}
function ensureEaNav(){
 const menu=document.querySelector('#sidebar .menu');if(!menu)return null;
 const matches=[...menu.querySelectorAll('[data-page="eaindicator"]')];
 let item=matches[0]||null;
 if(!item){item=document.createElement('div');item.className='menu-item';item.dataset.page='eaindicator';item.innerHTML='<span class="menu-icon">🧩</span><strong>EA &amp; Indicator</strong>';}
 matches.slice(1).forEach(x=>x.remove());
 item.style.order='7';
 item.onclick=function(){window.showPage?.('eaindicator',item);const pt=document.getElementById('pageTitle');if(pt)pt.textContent='EA & Indicator';load()};
 const signals=menu.querySelector('[data-page="signals"]');
 if(signals&&signals.nextElementSibling!==item)signals.insertAdjacentElement('afterend',item);
 return item;
}
function installPage(){addCss();let page=document.getElementById('page-eaindicator');if(!page){page=document.createElement('div');page.className='page';page.id='page-eaindicator';page.innerHTML=pageHtml();document.querySelector('.main-content,.content')?.appendChild(page)}
 ensureEaNav();
 document.querySelectorAll('#eaiTypeTabs .eai-chip').forEach(b=>b.onclick=()=>{state.type=b.dataset.v;document.querySelectorAll('#eaiTypeTabs .eai-chip').forEach(x=>x.classList.toggle('on',x===b));renderProducts()});
 document.querySelectorAll('#eaiAccessTabs .eai-chip').forEach(b=>b.onclick=()=>{state.access=b.dataset.v;document.querySelectorAll('#eaiAccessTabs .eai-chip').forEach(x=>x.classList.toggle('on',x===b));renderProducts()});
}
function productCard(p){
 const minDeposit=Math.max(0,Number(p.requirements?.min_deposit_usd)||0);
 const license=state.requests.find(r=>r.product_id===p.id&&['ready','downloaded'].includes(r.status)&&r.license_expires_at);
 const expiry=license?.license_expires_at||'';
 const expired=license&&Date.parse(expiry)<=Date.now();
 const licenseTimer=license?`<div class="eai-card-license-clock ${expired?'expired':''}" aria-label="License time remaining"><span>${expired?'LICENSE EXPIRED':'LICENSE REMAINING'}</span><strong data-eai-license-expiry="${esc(expiry)}">${esc(licenseRemaining(expiry))}</strong></div>`:'';
 return `<article class="eai-card" onclick="PSPEAIndicator.detail('${p.id}')"><div class="eai-cover">${p.cover_url?`<img loading="lazy" decoding="async" src="${esc(p.cover_url)}" alt="${esc(p.title)}">`:`<span>${p.product_type==='ea'?'🤖':'📊'}</span>`}</div><div class="eai-body"><div class="eai-kicker"><span>${p.product_type==='ea'?'EA':'Indicator'} · ${esc(p.platform)}</span><span>${/^v/i.test(String(p.version||''))?'':'v'}${esc(p.version||'1.0')}</span></div><div class="eai-title">${esc(p.title)}</div><div class="eai-desc">${esc(p.short_description||'Professional PipSePaisa trading tool.')}</div><div class="eai-meta"><span class="eai-tag ${p.access_type==='free'?'free':''}">${p.access_type==='free'?'FREE':esc(p.currency||'USD')+' '+Number(p.price||0).toFixed(0)}</span>${minDeposit?`<span class="eai-tag">Min ${esc(minDeposit)} broker deposit</span>`:''}<span class="eai-tag">Account Licensed</span><span class="eai-tag">View Details</span></div>${licenseTimer}${renewalButton(license)}</div></article>`;
}
function renderProducts(){const g=document.getElementById('eaiProductGrid');if(!g)return;const rows=state.products.filter(p=>(state.type==='all'||p.product_type===state.type)&&(state.access==='all'||p.access_type===state.access));g.innerHTML=rows.length?rows.map(productCard).join(''):'<div class="card" style="grid-column:1/-1;padding:30px;text-align:center;color:var(--text-muted)">No products in this filter yet.</div>'}
function setupLive(c,userId){
if(P.liveUser===userId||!c.channel)return;
if(P.liveChannel)try{c.removeChannel(P.liveChannel)}catch(e){}
P.liveUser=userId;
try{P.liveChannel=c.channel('psp-eai-user-license-'+userId).on('postgres_changes',{event:'UPDATE',schema:'public',table:'ea_indicator_requests',filter:'user_id=eq.'+userId},function(payload){
var row=payload.new||{},old=P.requests.find(function(x){return x.id===row.id});
if(!old)return;
if(row.status===old.status&&row.license_expires_at===old.license_expires_at&&row.licensed_file_path===old.licensed_file_path)return;
if(row.status!=='downloaded')toast('Indicator application updated: '+label(row.status));
api.load();
}).subscribe()}catch(e){P.liveUser=null;console.warn('EA license live updates unavailable',e)}
}
function renderRequests(){const box=document.getElementById('eaiMyRequests');if(!box)return;if(!state.requests.length){box.innerHTML='';return}box.innerHTML='<div class="eai-request-list"><div style="padding:11px 13px;border-bottom:1px solid var(--border);font-weight:900;font-size:12px">My Requests</div>'+state.requests.map(r=>`<div class="eai-request-row"><div><b>${esc(r.ea_indicator_products?.title||'Product')}</b><div style="color:var(--text-muted);font-size:8px;margin-top:2px">Account ${esc(r.trading_account_id)} · ${esc(r.broker)}</div></div><div class="eai-hide-mobile"><span class="eai-status">${esc(statusLabel(r.status))}</span></div><div class="eai-hide-mobile" style="color:var(--text-muted)">${new Date(r.created_at).toLocaleDateString()}</div><div>${r.status==='ready'||r.status==='downloaded'?`<button class="eai-download" onclick="PSPEAIndicator.download('${r.id}')">Download</button>`:`<span class="eai-status">${esc(statusLabel(r.status))}</span>`}</div></div>`).join('')+'</div>'}
async function load(){installPage();const c=db();if(!c)return;const u=await user();if(!u){document.getElementById('eaiProductGrid').innerHTML='<div class="card" style="grid-column:1/-1;padding:28px;text-align:center">Please log in to access EA & Indicator.</div>';return}const [pr,rr]=await Promise.all([c.from('ea_indicator_products').select('*').eq('status','published').order('display_order').order('created_at',{ascending:false}),c.from('ea_indicator_requests').select('*,ea_indicator_products(title,product_type,platform,access_type),ea_indicator_renewal_requests(id,status,created_at,license_expires_at)').eq('user_id',u.id).order('created_at',{ascending:false})]);state.products=pr.data||[];state.requests=rr.data||[];renderProducts();renderRequests()}
function modal(html){document.getElementById('eaiModalBack')?.remove();const b=document.createElement('div');b.id='eaiModalBack';b.className='eai-modalback';b.innerHTML='<div class="eai-modal">'+html+'</div>';b.onclick=e=>{if(e.target===b)b.remove()};document.body.appendChild(b)}

function pageContent(p){const r=(p&&p.requirements&&typeof p.requirements==='object')?p.requirements:{};return (r.product_page&&typeof r.product_page==='object')?r.product_page:{}}
function shotsFor(p){const a=[];if(p.cover_url)a.push(p.cover_url);for(const x of (Array.isArray(p.screenshots)?p.screenshots:[])){const u=typeof x==='string'?x:x?.url;if(u&&!a.includes(u))a.push(u)}return a}
function currentRequest(productId){return state.requests.find(r=>r.product_id===productId&&r.status!=='rejected')||null}
function selectShot(url,el){const im=document.getElementById('eaiMainShot');if(im)im.src=url;document.querySelectorAll('.eai-thumb').forEach(x=>x.classList.toggle('on',x===el))}
function switchTab(name,el){document.querySelectorAll('.eai-detail-tab').forEach(x=>x.classList.toggle('on',x===el));document.querySelectorAll('.eai-pane').forEach(x=>x.classList.toggle('on',x.dataset.pane===name))}
function listHtml(items){return Array.isArray(items)&&items.length?`<ul class="eai-list">${items.map(x=>`<li>${esc(typeof x==='string'?x:(x.title||x.text||''))}</li>`).join('')}</ul>`:''}
function infoCards(items){return Array.isArray(items)&&items.length?`<div class="eai-modegrid">${items.map(x=>`<div class="eai-info-card"><b>${esc(x.title||'')}</b><p>${esc(x.text||x.description||'')}</p></div>`).join('')}</div>`:''}
function recommendedTable(items){return Array.isArray(items)&&items.length?`<table class="eai-table"><thead><tr><th>Style</th><th>Chart</th><th>Pivot Mode</th></tr></thead><tbody>${items.map(x=>`<tr><td>${esc(x.style||'')}</td><td>${esc(x.chart||'')}</td><td>${esc(x.pivot||'')}</td></tr>`).join('')}</tbody></table>`:''}
function detail(id){const p=state.products.find(x=>x.id===id);if(!p)return;const minDeposit=Math.max(0,Number(p.requirements?.min_deposit_usd)||0);state.selected=p;const pc=pageContent(p),shots=shotsFor(p),req=currentRequest(p.id),features=Array.isArray(p.features)?p.features:[];const modes=pc.trading_modes||[],levels=pc.pivot_levels||[],recommended=pc.recommended_setup||[];const licenseIssued=!!req&&['ready','downloaded'].includes(req.status);
const expiryLabel=req?.license_expires_at?new Date(req.license_expires_at).toLocaleString(undefined,{day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'}):'Not specified';
const countdownBlock=licenseIssued?'<div class="eai-license-countdown">'+
 '<span class="eai-clock-label">LICENSE TIME REMAINING</span>'+
 '<strong data-eai-license-expiry="'+esc(req.license_expires_at||'')+'">'+esc(licenseRemaining(req.license_expires_at))+'</strong>'+
 '<small>Expires: '+esc(expiryLabel)+'</small></div>':'';
const reqButton=req?`<button class="eai-request-btn secondary" onclick="document.getElementById('eaiModalBack').remove()">${esc(statusLabel(req.status))}</button>`:`<button class="eai-request-btn" onclick="PSPEAIndicator.request('${p.id}')">Get Access Now</button>`;modal(`<div class="eai-mhead"><div><div class="eai-mhead-title">EA &amp; Indicator / ${p.product_type==='ea'?'EA':'Indicator'}</div><div style="color:var(--text-muted);font-size:8px;margin-top:3px">PipSePaisa licensed trading tools</div></div><button class="eai-x" onclick="document.getElementById('eaiModalBack').remove()">×</button></div><div class="eai-product-shell"><main class="eai-maincol"><div class="eai-gallery-main">${shots[0]?`<img id="eaiMainShot" src="${esc(shots[0])}" alt="${esc(p.title)}">`:`<div style="height:100%;display:grid;place-items:center;font-size:70px">📊</div>`}</div>${shots.length>1?`<div class="eai-thumbs">${shots.map((u,i)=>`<button class="eai-thumb ${i===0?'on':''}" onclick="PSPEAIndicator.selectShot('${esc(u)}',this)"><img src="${esc(u)}" alt="Screenshot ${i+1}"></button>`).join('')}</div>`:''}<div class="eai-product-top"><div class="eai-badges"><span class="eai-badge ${p.access_type==='free'?'green':'orange'}">${p.access_type==='free'?'FREE':esc(p.currency||'USD')+' '+Number(p.price||0).toFixed(2)}</span><span class="eai-badge orange">${esc(p.platform)}</span><span class="eai-badge">Version ${esc(p.version||'1.0')}</span><span class="eai-badge">Account-Locked License</span></div><h2>${esc(p.title)}</h2><div class="eai-caption">${esc(pc.short_caption||p.short_description||'')}</div></div><div class="eai-detail-tabs"><button class="eai-detail-tab on" onclick="PSPEAIndicator.switchTab('overview',this)">Overview</button><button class="eai-detail-tab" onclick="PSPEAIndicator.switchTab('features',this)">Features</button><button class="eai-detail-tab" onclick="PSPEAIndicator.switchTab('how',this)">How It Works</button><button class="eai-detail-tab" onclick="PSPEAIndicator.switchTab('installation',this)">Installation</button><button class="eai-detail-tab" onclick="PSPEAIndicator.switchTab('license',this)">License</button><button class="eai-detail-tab" onclick="PSPEAIndicator.switchTab('risk',this)">Risk</button></div><section class="eai-pane on" data-pane="overview"><div class="eai-section"><h3>Overview</h3><div class="eai-text">${esc(p.description||p.short_description||'')}</div></div>${pc.what_it_shows?.length?`<div class="eai-section"><h3>What Does the Indicator Show?</h3>${listHtml(pc.what_it_shows)}</div>`:''}${levels.length?`<div class="eai-section"><h3>Pivot Levels</h3><div class="eai-levels">${levels.map(x=>`<div class="eai-level ${x.type==='resistance'?'res':x.type==='support'?'sup':'pp'}"><b>${esc(x.code||x.title||'')}</b><span>${esc(x.label||'')}</span></div>`).join('')}</div></div>`:''}${recommended.length?`<div class="eai-section"><h3>Recommended Starting Setup</h3>${recommendedTable(recommended)}</div>`:''}<div class="eai-cta-band"><b>${esc(pc.cta_title||'Trade with Structure. Trade with Clarity.')}</b><div class="eai-text" style="margin-top:5px">${esc(pc.cta_text||'Request your account-licensed PipSePaisa trading tool.')}</div></div></section><section class="eai-pane" data-pane="features"><div class="eai-section"><h3>Key Features</h3>${listHtml(features)}</div>${pc.custom_chart_settings?`<div class="eai-section"><h3>Custom Chart Settings</h3><div class="eai-text">${esc(pc.custom_chart_settings)}</div></div>`:''}</section><section class="eai-pane" data-pane="how"><div class="eai-section"><h3>How It Works</h3><div class="eai-text">${esc(pc.how_it_works||p.usage_notes||'')}</div></div>${modes.length?`<div class="eai-section"><h3>Trading Modes</h3>${infoCards(modes)}</div>`:''}${pc.auto_pivot?`<div class="eai-section"><h3>Auto Pivot Mode</h3><div class="eai-text">${esc(pc.auto_pivot)}</div></div>`:''}<div class="eai-callout">${esc(pc.how_callout||'Signal arrows and dashboard guidance are analytical confirmations. The trader remains responsible for the final entry, stop loss, take profit and risk decision.')}</div></section><section class="eai-pane" data-pane="installation"><div class="eai-section"><h3>Installation</h3><div class="eai-text">${esc(p.installation||'')}</div></div><div class="eai-section"><h3>How to Use</h3><div class="eai-text">${esc(p.usage_notes||'')}</div></div>${p.changelog?`<div class="eai-section"><h3>Changelog</h3><div class="eai-text">${esc(p.changelog)}</div></div>`:''}</section><section class="eai-pane" data-pane="license"><div class="eai-section"><h3>License Information</h3><div class="eai-text">${esc(pc.license_info||'Each approved file is privately issued for the verified trading account submitted in your request.')}</div></div><div class="eai-callout">Free does not mean public download. Approval and account verification are required before your licensed file is released.</div></section><section class="eai-pane" data-pane="risk"><div class="eai-section"><h3>Important Notes</h3><div class="eai-text">${esc(pc.important_notes||'')}</div></div><div class="eai-risk"><h4>Risk Disclaimer</h4><div class="eai-text">${esc(pc.risk_disclaimer||'Trading leveraged financial instruments involves substantial risk and may result in loss of capital.')}</div></div></section></main><aside class="eai-sidecard"><div class="eai-badges"><span class="eai-badge green">${p.access_type==='free'?'FREE':'PAID'}</span><span class="eai-badge orange">${esc(p.platform)}</span></div><h3>${esc(p.title)}</h3><div class="eai-price">${p.access_type==='free'?'100% Free':esc(p.currency||'USD')+' '+Number(p.price||0).toFixed(2)}</div><div class="eai-side-meta"><div><span>Version</span><b>${esc(p.version||'1.0')}</b></div><div><span>Delivery</span><b>Private File</b></div><div><span>License</span><b>Trading Account</b></div><div><span>Status</span><b>${req?esc(statusLabel(req.status)):'Request Access'}</b></div></div>${countdownBlock}<div class="eai-license-note">${minDeposit?`Indicator fee $0. Minimum USD $${esc(minDeposit)} deposit in an eligible broker trading account required. This is not a fee to PipSePaisa. `:''}Submit your Trading Account ID, broker and deposit proof. After verification, Admin prepares a licensed build tied to your account number.</div>${reqButton}${renewalButton(req)}</aside></div>`)}
function selectedBrokerName(select,custom){const selected=String(select?.value||'').trim();if(!selected)throw Error('Please select your broker.');if(selected!=='Other')return selected;const name=String(custom?.value||'').trim();if(name.length<2||name.length>80||/^other$/i.test(name))throw Error('Enter your actual broker name (2–80 characters).');if(['exness','dprime','xm','hfm'].includes(name.toLowerCase()))throw Error('Please select '+name+' directly from the broker list.');return name;}
function showCustomBroker(select,input){const active=select.value==='Other';input.parentElement.hidden=!active;input.parentElement.style.display=active?'':'none';input.disabled=!active;input.required=active;}
async function request(id){const p=state.products.find(x=>x.id===id);if(!p)return;const minDeposit=Math.max(0,Number(p.requirements?.min_deposit_usd)||0);const existing=state.requests.find(r=>r.product_id===id);if(existing&&existing.status!=='rejected'){toast('You already have a request for this product.');return}const brokerOptions=p.slug==='p-plus-matrix-pro-mt5'?['Exness','XM','DPrime']:['Exness','XM','DPrime','HFM','Other'];modal(`<div class="eai-mhead"><div><b>Request Access — ${esc(p.title)}</b><div style="font-size:9px;color:var(--text-muted);margin-top:3px">Free access requires verification.${minDeposit?` Minimum USD $${esc(minDeposit)} broker-account deposit required; indicator fee $0.`:''} Your final file will be licensed to the submitted trading account.</div></div><button class="eai-x" onclick="document.getElementById('eaiModalBack').remove()">×</button></div><form class="eai-form" id="eaiRequestForm"><div class="eai-field"><label>Trading Account ID *</label><input id="eaiAccount" placeholder="e.g. 12345678" required></div><div class="eai-field"><label>Broker *</label><select id="eaiBroker" required><option value="">Select broker</option>${brokerOptions.map(x=>`<option value="${x}">${x}</option>`).join('')}</select></div><div class="eai-field" hidden><label for="eaiOtherBroker">Actual Broker Name *</label><input id="eaiOtherBroker" maxlength="80" disabled placeholder="Enter your broker name"></div><div class="eai-field"><label>${minDeposit?`Broker Deposit (USD) — Minimum $${esc(minDeposit)} *`:'Available Deposit (USD)'}</label><input id="eaiDeposit" type="number" min="${minDeposit||0}" step="0.01" placeholder="${minDeposit?`Minimum $${esc(minDeposit)}`:'Optional amount'}" ${minDeposit?'required':''}></div><div class="eai-field"><label>Deposit Proof *</label><input id="eaiDepositProof" type="file" accept="image/*,.pdf" required></div>${p.access_type==='paid'?'<div class="eai-field eai-wide"><label>Payment / Purchase Proof *</label><input id="eaiPaymentProof" type="file" accept="image/*,.pdf" required></div>':''}<div class="eai-field eai-wide"><label>Note (optional)</label><textarea id="eaiNote" rows="3" placeholder="Any account or verification note"></textarea></div><div class="eai-wide eai-callout">${minDeposit?`The USD $${esc(minDeposit)} is deposited with your broker, not paid to PipSePaisa. Verification is required.<div style="height:6px"></div>`:''}After approval: Pending Review → License Preparing → Ready to Download. The licensed file is private to your account.</div><div class="eai-actions"><button type="button" class="eai-secondary" onclick="document.getElementById('eaiModalBack').remove()">Cancel</button><button type="submit" class="eai-primary">Submit Request</button></div></form>`);const broker=document.getElementById('eaiBroker'),custom=document.getElementById('eaiOtherBroker');broker.addEventListener('change',()=>showCustomBroker(broker,custom));showCustomBroker(broker,custom);document.getElementById('eaiRequestForm').onsubmit=e=>submitRequest(e,p,existing)}
async function upload(bucket,path,file){if(!file)return null;const c=db();const clean=(file.name||'proof').replace(/[^a-zA-Z0-9._-]/g,'_');const full=path+'/'+Date.now()+'-'+clean;const r=await c.storage.from(bucket).upload(full,file,{upsert:false});if(r.error)throw r.error;return full}
async function submitRequest(e,p,existing){e.preventDefault();const c=db(),u=await user();if(!c||!u)return;const btn=e.target.querySelector('[type=submit]');btn.disabled=true;btn.textContent='Submitting…';try{const brokerName=selectedBrokerName(document.getElementById('eaiBroker'),document.getElementById('eaiOtherBroker'));const id=existing?.id||crypto.randomUUID();const base=u.id+'/'+id;const depFile=document.getElementById('eaiDepositProof')?.files?.[0]||null,payFile=document.getElementById('eaiPaymentProof')?.files?.[0]||null;if(p.access_type==='free'&&!depFile&&!existing?.deposit_proof_path)throw new Error('Deposit proof is required for this free tool request.');if(p.access_type==='paid'&&!payFile&&!existing?.payment_proof_path)throw new Error('Payment proof is required for this paid tool request.');const depositAmount=Number(document.getElementById('eaiDeposit').value||0),minimumDeposit=Math.max(0,Number(p.requirements?.min_deposit_usd)||0);if(minimumDeposit>0&&(!Number.isFinite(depositAmount)||depositAmount<minimumDeposit))throw new Error('A minimum USD $'+minimumDeposit+' broker deposit is required for this indicator.');const dep=depFile?await upload('ea-indicator-proofs',base,depFile):existing?.deposit_proof_path||null;const pay=payFile?await upload('ea-indicator-proofs',base,payFile):existing?.payment_proof_path||null;const row={id,product_id:p.id,user_id:u.id,trading_account_id:document.getElementById('eaiAccount').value.trim(),broker:brokerName,deposit_amount:depositAmount,deposit_proof_path:dep,payment_proof_path:pay,user_note:document.getElementById('eaiNote').value.trim(),status:'pending',updated_at:new Date().toISOString()};let r;if(existing)r=await c.from('ea_indicator_requests').update(row).eq('id',id);else r=await c.from('ea_indicator_requests').insert(row);if(r.error)throw r.error;document.getElementById('eaiModalBack')?.remove();toast('Request submitted. Admin will verify and prepare your licensed file.');await load()}catch(err){alert(err.message||'Request failed.');btn.disabled=false;btn.textContent='Submit Request'}}
async function download(id){
 const c=db(),r=state.requests.find(x=>x.id===id);
 if(!c||!r?.licensed_file_path)return false;
 if(r.license_expires_at&&Date.parse(r.license_expires_at)<=Date.now()){toast('This license has expired. Please contact support.','error');return false}
 try{
  await saveLicensedFile(c,r);
  const now=new Date().toISOString();
  const upd=await c.from('ea_indicator_requests').update({downloaded_at:now,status:'downloaded'}).eq('id',id);
  if(upd.error)console.warn('File saved, but tracking failed:',upd.error.message);
  else{r.status='downloaded';r.downloaded_at=now}
  return true;
 }catch(err){toast('Download failed: '+(err.message||'Please retry.'),'error');return false}
}
const renewalBusy=new Set();
async function requestNewFile(id){
 const r=state.requests.find(x=>x.id===id);
 if(!renewalEligible(r))return alert('New file requests open 48 hours before license expiry.');
 if(renewalPending(r)||renewalBusy.has(id))return;
 if(!confirm('Request a new account-specific licensed file? Your current file stays available until its original expiry.'))return;
 renewalBusy.add(id);
 try{
  const c=db(),u=await user();if(!c||!u||u.id!==r.user_id)throw Error('Please sign in again.');
  const result=await c.from('ea_indicator_renewal_requests').insert({request_id:r.id,user_id:u.id,license_expires_at:r.license_expires_at});
  if(result.error&&result.error.code!=='23505')throw result.error;
  document.getElementById('eaiModalBack')?.remove();
  toast('New file requested. Admin will review and issue your private file.');
  await window.PSPEAIndicator.load();
 }catch(e){alert(e.message||'Could not request a new file. Please retry.');}
 finally{renewalBusy.delete(id);}
}
window.PSPEAIndicator={load,detail,request,download,switchTab,selectShot,requestNewFile,renewalEligible,renewalPending,_getCatalog:()=>state.products};
function init(){installPage();[80,300,800,1600,2800].forEach(ms=>setTimeout(ensureEaNav,ms));}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();


/* PipSePaisa V341: premium 3-step EA/Indicator applications, tracking and mobile UX */
(function(){
'use strict';
if(window.__PSP_EAI_PREMIUM_V341__ || !window.PSPEAIndicator)return;
window.__PSP_EAI_PREMIUM_V341__=true;
var api=window.PSPEAIndicator, oldLoad=api.load,oldDetail=api.detail;
var P={requests:[],events:[],accounts:[],wizard:null,liveUser:null,liveChannel:null};
var client=function(){return window.sb||null};
var safe=function(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})};
var label=function(s){return ({pending:'Application Submitted',under_review:'Under Review',approved:'Approved',license_preparing:'License Preparing',ready:'Ready to Download',downloaded:'Downloaded',rejected:'Action Required'})[s]||s};
var fmt=function(s){try{return new Date(s).toLocaleDateString(undefined,{day:'2-digit',month:'short',year:'numeric'})}catch(e){return ''}};
var toast=function(s,t){if(window.pipToast)window.pipToast(s,t||'ok');else alert(s)};
var d=function(id){return document.getElementById(id)};
var renderError=function(s){var n=d('eaiPError');if(n){n.textContent=s||'';n.style.display=s?'block':'none'}};
var css=document.createElement('style');css.id='psp-eai-premium-v341-css';
css.textContent=[
'#page-eaindicator{--eai-o:#F39522}#page-eaindicator .eai-hero{padding:24px;border-radius:20px;background:linear-gradient(125deg,var(--bg-card),color-mix(in srgb,#F39522 10%,var(--bg-card)))}',
'#page-eaindicator .eai-sub,#page-eaindicator .eai-desc,#page-eaindicator .eai-text{font-size:13px;line-height:1.65}#page-eaindicator .eai-title{font-size:16px}#page-eaindicator .eai-kicker,#page-eaindicator .eai-tag,#page-eaindicator .eai-badge{font-size:10px}',
'.eai-modal .eai-license-note{font-size:12px}.eai-modal .eai-detail-tab{font-size:12px}.eai-modal .eai-callout{font-size:12px}.eai-modal .eai-side-meta span{font-size:10px}.eai-modal .eai-side-meta b{font-size:12px}',
'.eaiP-card{border:1px solid var(--border);background:var(--bg-card);border-radius:18px;padding:17px;box-shadow:0 5px 20px rgba(0,0,0,.025)}.eaiP-cardlist{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px;margin-bottom:20px}',
'.eaiP-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;margin-bottom:12px}.eaiP-head h3{margin:3px 0 5px;font-size:16px;line-height:1.35}.eaiP-kicker{font-size:10px;text-transform:uppercase;letter-spacing:.08em;font-weight:800;color:var(--text-muted)}',
'.eaiP-status{display:inline-flex;align-items:center;gap:5px;border-radius:99px;padding:6px 9px;font-weight:850;font-size:10px;background:rgba(243,149,34,.12);color:#b86b07;white-space:nowrap}.eaiP-status.ready,.eaiP-status.downloaded{background:rgba(22,163,74,.12);color:#15803d}.eaiP-status.rejected{background:rgba(220,38,38,.10);color:#dc2626}',
'.eaiP-meta{color:var(--text-muted);font-size:12px;line-height:1.65;margin-bottom:12px}.eaiP-bar{height:5px;border-radius:12px;background:var(--bg-elevated);overflow:hidden;margin:12px 0}.eaiP-bar span{display:block;height:100%;border-radius:12px;background:linear-gradient(90deg,#F39522,#ffd46a)}',
'.eaiP-btn{border:0;background:#F39522;color:#18202c;border-radius:11px;font-size:13px;font-weight:850;padding:11px 15px;cursor:pointer;min-height:42px}.eaiP-btn:hover{filter:brightness(.97)}.eaiP-btn.secondary{border:1px solid var(--border);background:var(--bg-elevated);color:var(--text-primary,#18202c)}.eaiP-btn:disabled{opacity:.55;cursor:wait}',
'.eaiP-wizard{padding:22px 24px 24px;max-width:760px;margin:auto}.eaiP-wizardHeader{padding:16px 22px;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;gap:12px;align-items:center;background:var(--bg-card);border-radius:20px 20px 0 0}.eaiP-wizardHeader h2{margin:5px 0 0;font-size:21px;line-height:1.3}.eaiP-wizardMeta{font-size:11px;letter-spacing:.09em;font-weight:850;color:var(--text-muted)}',
'.eaiP-steps{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:0 0 23px}.eaiP-step{border-top:4px solid var(--border);padding-top:10px;color:var(--text-muted);font-size:12px;font-weight:700}.eaiP-step.active{border-color:#F39522;color:var(--text-primary)}.eaiP-step.done{border-color:#16a34a}',
'.eaiP-wizard h3{font-size:20px;margin:0 0 5px}.eaiP-help{color:var(--text-muted);font-size:13px;line-height:1.65;margin-bottom:17px}.eaiP-fields{display:grid;grid-template-columns:1fr 1fr;gap:15px}.eaiP-field{min-width:0}.eaiP-field.wide{grid-column:1/-1}.eaiP-field label{display:block;font-size:12px;font-weight:800;margin-bottom:8px;color:var(--text-primary)}.eaiP-field input,.eaiP-field select,.eaiP-field textarea{display:block;width:100%;box-sizing:border-box;border:1px solid var(--border);background:var(--bg-card);color:var(--text-primary);border-radius:11px;padding:12px 13px;font-size:14px;min-height:45px}.eaiP-field input:focus,.eaiP-field select:focus,.eaiP-field textarea:focus{outline:2px solid rgba(243,149,34,.38);border-color:#F39522}.eaiP-field small{display:block;margin-top:5px;color:var(--text-muted);font-size:11px}',
'.eaiP-note{background:rgba(243,149,34,.08);border:1px solid rgba(243,149,34,.24);border-radius:13px;padding:13px;margin-top:16px;font-size:13px;line-height:1.6}.eaiP-priceRow{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:9px 0;border-bottom:1px solid var(--border);font-size:13px}.eaiP-priceRow:last-child{border-bottom:0}.eaiP-priceRow b{color:#16803a;font-size:16px}',
'.eaiP-wizardActions{display:flex;justify-content:space-between;gap:12px;margin-top:24px}.eaiP-wizardActions .eaiP-btn.primary{margin-left:auto;min-width:160px}.eaiP-error{border:1px solid rgba(220,38,38,.25);background:rgba(220,38,38,.08);color:#c52222;border-radius:10px;padding:11px 13px;font-size:13px;margin-top:12px}',
'.eaiP-review{border:1px solid var(--border);border-radius:14px;background:var(--bg-card);padding:15px}.eaiP-reviewline{display:flex;justify-content:space-between;gap:12px;padding:9px 0;font-size:13px;border-bottom:1px solid var(--border)}.eaiP-reviewline:last-child{border:0}.eaiP-reviewline span{color:var(--text-muted)}',
'.eaiP-track{padding:22px 24px}.eaiP-tracklist{list-style:none;padding:0;margin:18px 0}.eaiP-tracklist li{display:flex;align-items:flex-start;gap:12px;padding:0 0 20px;position:relative;font-size:13px}.eaiP-tracklist li:not(:last-child):before{content:"";position:absolute;left:12px;top:25px;bottom:1px;border-left:2px solid var(--border)}.eaiP-dot{width:25px;height:25px;flex:0 0 25px;border-radius:50%;display:grid;place-items:center;background:var(--bg-elevated);color:var(--text-muted);font-size:12px;font-weight:900;position:relative;z-index:1}.eaiP-done .eaiP-dot{background:#16a34a;color:white}.eaiP-now .eaiP-dot{background:#F39522;color:#18202c}.eaiP-tracklist strong{display:block;margin:2px 0 3px;font-size:14px}.eaiP-tracklist small{display:block;color:var(--text-muted);line-height:1.5;font-size:12px}.eaiP-trackActions{display:flex;flex-wrap:wrap;gap:9px;margin-top:15px}',
'.eaiP-events{border:1px solid var(--border);background:var(--bg-card);border-radius:12px;padding:13px;margin-top:16px}.eaiP-events p{font-size:12px;line-height:1.55;margin:9px 0;color:var(--text-muted)}',
'@media(max-width:700px){.eaiP-wizard{padding:14px}.eaiP-wizardHeader{padding:14px}.eaiP-wizardHeader h2{font-size:18px}.eaiP-fields{grid-template-columns:1fr}.eaiP-field.wide{grid-column:auto}.eaiP-wizard h3{font-size:18px}.eaiP-track{padding:16px}.eaiP-cardlist{grid-template-columns:1fr}.eaiP-wizardActions{position:sticky;bottom:0;z-index:4;background:var(--bg-main,#f4eee2);padding:12px 0 0}.eaiP-btn{font-size:13px}}'
].join('');
document.head.appendChild(css);
function statusIndex(s){return ({pending:0,under_review:1,approved:2,license_preparing:3,ready:4,downloaded:5})[s]??0}
function progress(s){return s==='rejected'?12:([12,28,48,72,100,100][statusIndex(s)]||12)}
async function me(){var c=client();if(!c)return null;var q=await c.auth.getUser();return q.data&&q.data.user}
async function syncData(){var c=client(),u=await me();if(!c||!u)return;var out=await Promise.all([
c.from('ea_indicator_requests').select('*,ea_indicator_products(title,product_type,platform,access_type),ea_indicator_renewal_requests(id,status,created_at,license_expires_at)').eq('user_id',u.id).order('created_at',{ascending:false}),
c.from('ea_indicator_request_events').select('request_id,from_status,to_status,note,created_at').eq('user_id',u.id).order('created_at',{ascending:true}).limit(200),
c.from('account_verifications').select('broker,trading_account_id,submission_status,approved_expires_at,available_deposit').eq('user_id',u.id)
]);
P.requests=out[0].data||[];P.events=out[1].data||[];P.accounts=(out[2].data||[]).filter(function(x){return String(x.submission_status).toLowerCase()==='approved'&&(!x.approved_expires_at||new Date(x.approved_expires_at).getTime()>Date.now())});
renderRequests();setupLive(c,u.id);
}
function renderRequests(){
var box=d('eaiMyRequests');if(!box)return;
if(!P.requests.length){box.innerHTML='';return}
box.innerHTML='<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin:0 0 11px"><div><h3 style="margin:0 0 2px;font-size:18px">My Licenses & Applications</h3><div style="font-size:12px;color:var(--text-muted)">Track approvals, private files and request history.</div></div><span class="eaiP-kicker">'+P.requests.length+' TOTAL</span></div><div class="eaiP-cardlist">'+P.requests.map(function(r){
var ready=r.status==='ready'||r.status==='downloaded';
return '<div class="eaiP-card"><div class="eaiP-head"><div><div class="eaiP-kicker">'+safe(r.ea_indicator_products?.platform||'MT5')+' · PRIVATE LICENSE</div><h3>'+safe(r.ea_indicator_products?.title||'PipSePaisa Indicator')+'</h3></div><span class="eaiP-status '+safe(r.status)+'">'+safe(label(r.status))+'</span></div><div class="eaiP-meta">'+safe(r.broker)+' · Account '+safe(r.trading_account_id)+'<br>Submitted '+safe(fmt(r.created_at))+' · Updated '+safe(fmt(r.updated_at))+'</div><div class="eaiP-bar"><span style="width:'+progress(r.status)+'%"></span></div><div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="eaiP-btn secondary" onclick="PSPEAIndicator.track(\''+safe(r.id)+'\')">Track Application</button>'+(ready?'<button type="button" class="eaiP-btn" onclick="PSPEAIndicator.download(\''+safe(r.id)+'\')">↓ Download EX File</button>':r.status==='rejected'?'<button type="button" class="eaiP-btn" onclick="PSPEAIndicator.request(\''+safe(r.product_id)+'\')">Correct & Resubmit</button>':'')+'</div></div>';
}).join('')+'</div>';
}
var chartApplicationOpened=false;
api.load=async function(){
 var result=await oldLoad.apply(api,arguments);await syncData();
 if(!chartApplicationOpened&&/^\/eaindicator\/?$/.test(location.pathname)&&new URLSearchParams(location.search).get('apply')==='p-plus-matrix-pro-mt5'){
  var product=api._getCatalog().find(function(x){return x.slug==='p-plus-matrix-pro-mt5'&&x.status==='published'});
  if(product){chartApplicationOpened=true;await api.request(product.id);}
 }
 return result;
};
api.detail=function(id){oldDetail.apply(api,arguments);var req=P.requests.find(function(x){return x.product_id===id&&x.status!=='rejected'});var b=document.querySelector('#eaiModalBack .eai-request-btn.secondary');if(req&&b){var ready=['ready','downloaded'].includes(req.status);b.textContent=ready?'Download My Licensed File':'Track My Application';b.onclick=function(){ready?api.download(req.id):api.track(req.id)}}};
function popup(content,cls){
d('eaiModalBack')?.remove();
var back=document.createElement('div');back.className='eai-modalback';back.id='eaiModalBack';
back.innerHTML='<div class="eai-modal '+(cls||'')+'">'+content+'</div>';
back.addEventListener('click',function(e){if(e.target===back)back.remove()});
document.body.appendChild(back);
return back;
}
api.track=function(id){
var r=P.requests.find(function(x){return x.id===id});if(!r){toast('Please refresh to view this application.','error');return}
var stages=[['pending','Application Submitted','Your request was received.'],['under_review','Account Verification','Broker, account and deposit proof are being reviewed.'],['approved','Application Approved','Trading account approved for this license.'],['license_preparing','License Preparation','A private licensed build is being prepared.'],['ready','Ready to Download','Your account-specific file is available.']];
var index=statusIndex(r.status),events=P.events.filter(function(e){return e.request_id===r.id});
var timeline=stages.map(function(s,i){var done=r.status!=='rejected'&&i<index;var active=r.status!=='rejected'&&i===index;return '<li class="'+(done?'eaiP-done':active?'eaiP-now':'')+'"><span class="eaiP-dot">'+(done?'✓':i+1)+'</span><div><strong>'+s[1]+'</strong><small>'+s[2]+'</small></div></li>'}).join('');
var rejected=r.status==='rejected';
var history=events.length?'<div class="eaiP-events"><strong>Application Activity</strong>'+events.slice(-8).reverse().map(function(e){return '<p>'+safe(fmt(e.created_at))+' — '+safe(label(e.to_status))+(e.note?' · '+safe(e.note):'')+'</p>'}).join('')+'</div>':'';
popup('<div class="eaiP-wizardHeader"><div><div class="eaiP-wizardMeta">PIPSEPAISA · LICENSE TRACKING</div><h2>'+safe(r.ea_indicator_products?.title||'Indicator License')+'</h2></div><button class="eai-x" type="button" aria-label="Close" onclick="document.getElementById(\'eaiModalBack\').remove()">×</button></div><div class="eaiP-track"><div class="eaiP-head"><div><div class="eaiP-kicker">BROKER · ACCOUNT</div><strong>'+safe(r.broker)+' · '+safe(r.trading_account_id)+'</strong></div><span class="eaiP-status '+safe(r.status)+'">'+safe(label(r.status))+'</span></div>'+(rejected?'<div class="eaiP-error"><strong>Application needs correction</strong><div style="margin-top:5px">'+safe(r.admin_note||'Please check your broker verification and deposit proof, then resubmit your request.')+'</div></div>':'')+'<ul class="eaiP-tracklist">'+timeline+'</ul>'+history+'<div class="eaiP-trackActions">'+(r.status==='ready'||r.status==='downloaded'?'<button class="eaiP-btn" type="button" onclick="PSPEAIndicator.download(\''+safe(r.id)+'\')">Download My Licensed File</button>':'')+(rejected?'<button class="eaiP-btn" type="button" onclick="PSPEAIndicator.request(\''+safe(r.product_id)+'\')">Correct & Resubmit</button>':'')+'<button class="eaiP-btn secondary" type="button" onclick="document.getElementById(\'eaiModalBack\').remove()">Close</button></div></div>','eaiP-trackModal');
};
api.request=async function(id){
var c=client(),u=await me();if(!c||!u){toast('Please sign in to request access.','error');return}
var query=await c.from('ea_indicator_products').select('*').eq('id',id).eq('status','published').maybeSingle();if(query.error||!query.data){toast('Indicator is not available.','error');return}
var p=query.data,existing=P.requests.find(function(x){return x.product_id===id});
if(existing&&existing.status!=='rejected'){api.track(existing.id);return}
P.wizard={p:p,existing:existing,user:u,step:1};
var min=Math.max(0,Number(p.requirements?.min_deposit_usd)||0);
var eligibleAccounts=P.accounts.filter(function(a){return p.slug!=='p-plus-matrix-pro-mt5'||['exness','dprime','xm'].includes(String(a.broker||'').toLowerCase())});
var defaultAccount=eligibleAccounts[0]||null;
/* A single broker/account form is clearer than duplicating the verified account on top. */
var verifiedOptions='';
var brokers=(p.slug==='p-plus-matrix-pro-mt5'?['Exness','DPrime','XM']:['Exness','DPrime','XM','HFM','Other']);
var prevBroker=String(existing?.broker||defaultAccount?.broker||''),prevAccount=existing?.trading_account_id||defaultAccount?.trading_account_id||'';
var prevCustom=prevBroker&&!brokers.some(b=>b.toLowerCase()===prevBroker.toLowerCase())&&brokers.includes('Other')?prevBroker:'';
if(prevCustom)prevBroker='Other';
popup('<div class="eaiP-wizardHeader"><div><div class="eaiP-wizardMeta">PIPSEPAISA · SOFTWARE LICENSING</div><h2>'+safe(p.title)+'</h2></div><button type="button" class="eai-x" aria-label="Close" onclick="document.getElementById(\'eaiModalBack\').remove()">×</button></div><form class="eaiP-wizard" id="eaiPForm"><div class="eaiP-steps"><div class="eaiP-step active" data-s="1">01 · Account</div><div class="eaiP-step" data-s="2">02 · Verification</div><div class="eaiP-step" data-s="3">03 · Review</div></div><section data-p="1"><h3>Connect Your Trading Account</h3><div class="eaiP-help">Your private MT5 file will be licensed to the trading account you submit.</div><div class="eaiP-fields">'+verifiedOptions+'<div class="eaiP-field"><label for="eaiPBroker">Trading Broker *</label><select id="eaiPBroker" required><option value="">Select Broker</option>'+brokers.map(function(b){return '<option value="'+b+'" '+(prevBroker.toLowerCase()===b.toLowerCase()?'selected':'')+'>'+b+'</option>'}).join('')+'</select></div><div class="eaiP-field" hidden><label for="eaiPOtherBroker">Actual Broker Name *</label><input id="eaiPOtherBroker" type="text" maxlength="80" disabled placeholder="Enter your broker name" value="'+safe(prevCustom)+'"></div><div class="eaiP-field"><label for="eaiPAccount">MT5 Trading Account ID *</label><input id="eaiPAccount" type="text" inputmode="numeric" pattern="[0-9]{4,20}" maxlength="20" required placeholder="Enter account number" value="'+safe(prevAccount)+'"><small>Enter the exact broker trading account number.</small></div></div><div class="eaiP-note">✓ Account-specific license &nbsp;·&nbsp; ✓ Secure private file delivery &nbsp;·&nbsp; ✓ Admin verification</div></section><section data-p="2" hidden><h3>Deposit & Verification</h3><div class="eaiP-help">Existing verified accounts can reuse their approved deposit verification. New accounts will require proof.</div><div id="eaiPEligibility" class="eaiP-note" style="margin:0 0 14px" role="status" aria-live="polite"></div><div class="eaiP-fields"><div class="eaiP-field"><label for="eaiPDeposit">Available Broker Deposit (USD)'+(min?' — Minimum $'+safe(min):'')+' *</label><input id="eaiPDeposit" type="number" step="0.01" min="'+min+'" required placeholder="'+(min?'Minimum $'+min:'USD amount')+'" value="'+(existing?.deposit_amount??'')+'"></div><div class="eaiP-field"><label for="eaiPProof">Deposit Proof '+(existing?.deposit_proof_path?'(Already on file)':'*')+'</label><input id="eaiPProof" type="file" accept="image/png,image/jpeg,image/webp,application/pdf,.pdf" '+(existing?.deposit_proof_path?'':'required')+'><small>PNG, JPG, WEBP or PDF · Maximum 8MB</small></div>'+(p.access_type==='paid'?'<div class="eaiP-field wide"><label for="eaiPPayment">Purchase/Payment Proof '+(existing?.payment_proof_path?'(Already on file)':'*')+'</label><input id="eaiPPayment" type="file" accept="image/png,image/jpeg,image/webp,application/pdf,.pdf" '+(existing?.payment_proof_path?'':'required')+'></div>':'')+'<div class="eaiP-field wide"><label for="eaiPNote">Additional Note (Optional)</label><textarea id="eaiPNote" rows="3" placeholder="Anything our verification team should know">'+safe(existing?.user_note||'')+'</textarea></div></div><div class="eaiP-note"><strong>Important:</strong> '+(min?'The $'+safe(min)+' deposit stays in your own eligible broker account. PipSePaisa does not collect that deposit.':'Your account will be verified before the licensed file is issued.')+'</div></section><section data-p="3" hidden><h3>Review Your Application</h3><div class="eaiP-help">Check the details before submitting your account-specific license request.</div><div class="eaiP-review" id="eaiPReview"></div><div class="eaiP-note">After submission: Account Review → Approval → License Preparation → Private Download. You can track progress anytime under My Licenses.</div></section><div id="eaiPError" class="eaiP-error" style="display:none"></div><div class="eaiP-wizardActions"><button type="button" class="eaiP-btn secondary" id="eaiPBack" onclick="PSPEAIndicator.wizardBack()" style="visibility:hidden">Back</button><button type="button" class="eaiP-btn primary" id="eaiPNext" onclick="PSPEAIndicator.wizardNext()">Continue →</button><button type="submit" class="eaiP-btn primary" id="eaiPSubmit" style="display:none">Submit Application →</button></div></form>','eaiP-wizardModal');
d('eaiPForm').onsubmit=function(e){e.preventDefault();api.wizardSubmit()};
function currentMatch(){return eligibleAccounts.find(function(a){return String(a.broker||'').toLowerCase()===wizardBroker(false).toLowerCase()});}
showWizardCustom();
if(d('eaiPBroker'))d('eaiPBroker').addEventListener('change',function(){
  showWizardCustom();var match=currentMatch();
  d('eaiPAccount').value=match?String(match.trading_account_id||''):'';updateEligibility();
});d('eaiPOtherBroker').addEventListener('input',updateEligibility);d('eaiPAccount').addEventListener('input',updateEligibility);d('eaiPDeposit').addEventListener('input',updateEligibility);updateEligibility();
};
function showWizardCustom(){var select=d('eaiPBroker'),input=d('eaiPOtherBroker'),active=select.value==='Other';input.parentElement.hidden=!active;input.parentElement.style.display=active?'':'none';input.disabled=!active;input.required=active;}
function wizardBroker(strict){var select=d('eaiPBroker'),input=d('eaiPOtherBroker'),selected=String(select?.value||'').trim();if(selected!=='Other')return selected;var name=String(input?.value||'').trim();if(name.length<2||name.length>80||/^other$/i.test(name)||['exness','dprime','xm','hfm'].includes(name.toLowerCase())){if(strict){input?.focus();throw Error('Enter your actual broker name, or select a listed broker directly.')}return '';}return name;}
function verifiedFunding(){
var w=P.wizard;if(!w)return null;var broker=wizardBroker(false).toLowerCase(),account=String(d('eaiPAccount')?.value||'').trim(),min=Number(w.p.requirements?.min_deposit_usd)||0;
return P.accounts.find(function(a){return String(a.broker||'').toLowerCase()===broker&&String(a.trading_account_id||'').trim()===account&&Number(a.available_deposit)>=min&&Number(a.available_deposit)>=Number(d('eaiPDeposit')?.value||0)})||null
}
function updateEligibility(){
if(!P.wizard)return;var a=verifiedFunding(),deposit=d('eaiPDeposit'),proof=d('eaiPProof'),note=d('eaiPEligibility');if(!deposit||!proof)return;
var broker=wizardBroker(false).toLowerCase(),account=String(d('eaiPAccount')?.value||'').trim();
var match=P.accounts.find(function(v){return String(v.broker||'').toLowerCase()===broker&&String(v.trading_account_id||'').trim()===account});
if(match&&Number(match.available_deposit)>=Number(P.wizard.p.requirements?.min_deposit_usd||0)&&(!deposit.value||Number(deposit.value)>Number(match.available_deposit))){deposit.value=Number(match.available_deposit).toFixed(2);a=verifiedFunding()}
proof.required=!a&&!Boolean(P.wizard.existing?.deposit_proof_path);
if(note){note.style.background=a?'rgba(22,163,74,.08)':'rgba(243,149,34,.08)';note.textContent=a?'✓ Broker and deposit verified: $'+Number(a.available_deposit).toFixed(2)+'. No duplicate proof needed.':match?'Your approved funding is below the minimum. Upload a new deposit proof.':'This account is not yet verified. Upload proof for review.'}
}
function validateFile(f){if(!f)return;var ext=(f.name||'').toLowerCase();if(f.size>8*1024*1024)throw Error('File must be 8MB or smaller.');if(!(/\.(png|jpe?g|webp|pdf)$/.test(ext)))throw Error('Only PNG, JPG, WEBP or PDF files are supported.')}
function validate(n){
if(n===1){var broker=d('eaiPBroker'),account=d('eaiPAccount');if(!broker.value){broker.focus();throw Error('Please select your broker.')}wizardBroker(true);if(!/^\d{4,20}$/.test(account.value.trim())){account.focus();throw Error('Enter a valid 4–20 digit MT5 trading account number.')}}
if(n===2){var p=P.wizard.p,min=Math.max(0,Number(p.requirements?.min_deposit_usd)||0),v=Number(d('eaiPDeposit').value);if(!Number.isFinite(v)||d('eaiPDeposit').value===''||v<min){d('eaiPDeposit').focus();throw Error('Please enter an eligible broker deposit'+(min?' of at least $'+min:'')+'.')}
var dep=d('eaiPProof').files[0];if(!dep&&!P.wizard.existing?.deposit_proof_path&&!verifiedFunding())throw Error('Please upload your deposit proof or choose an eligible verified account.');validateFile(dep);
if(p.access_type==='paid'){var pay=d('eaiPPayment').files[0];if(!pay&&!P.wizard.existing?.payment_proof_path)throw Error('Please upload your payment proof.');validateFile(pay)}
}}
api.wizardBack=function(){if(!P.wizard)return;P.wizard.step=Math.max(1,P.wizard.step-1);showStep()};
api.wizardNext=function(){if(!P.wizard)return;try{validate(P.wizard.step);renderError('');P.wizard.step=Math.min(3,P.wizard.step+1);showStep()}catch(e){renderError(e.message)}};
function showStep(){
var n=P.wizard.step;updateEligibility();
document.querySelectorAll('#eaiPForm [data-p]').forEach(function(x){x.hidden=Number(x.dataset.p)!==n});
document.querySelectorAll('#eaiPForm [data-s]').forEach(function(x){x.classList.toggle('active',Number(x.dataset.s)===n);x.classList.toggle('done',Number(x.dataset.s)<n)});
d('eaiPBack').style.visibility=n===1?'hidden':'visible';d('eaiPNext').style.display=n===3?'none':'inline-flex';d('eaiPSubmit').style.display=n===3?'inline-flex':'none';
if(n===3){var p=P.wizard.p,min=Math.max(0,Number(p.requirements?.min_deposit_usd)||0);d('eaiPReview').innerHTML=[
['Product',p.title],['Broker',wizardBroker(true)],['Account',d('eaiPAccount').value],['Broker Deposit','$'+Number(d('eaiPDeposit').value).toFixed(2)],['Indicator Fee',p.access_type==='free'?'100% Free':'USD $'+Number(p.price||0).toFixed(2)],['Minimum Required Deposit',min?'$'+min:'Not specified'],['Deposit Proof',d('eaiPProof').files[0]?.name||(P.wizard.existing?.deposit_proof_path?'Previously uploaded':verifiedFunding()?'Existing approved verification':'Missing')]
].map(function(x){return '<div class="eaiP-reviewline"><span>'+safe(x[0])+'</span><strong>'+safe(x[1])+'</strong></div>'}).join('')}
d('eaiModalBack')?.querySelector('.eai-modal')?.scrollTo(0,0);
}
async function uploadProof(c,bucket,path,f){if(!f)return null;validateFile(f);var filename=(f.name||'proof').replace(/[^a-zA-Z0-9._-]/g,'_');var full=path+'/'+Date.now()+'-'+Math.random().toString(36).slice(2,6)+'-'+filename;var x=await c.storage.from(bucket).upload(full,f,{upsert:false});if(x.error)throw x.error;return full}
api.wizardSubmit=async function(){
if(!P.wizard)return;var w=P.wizard,c=client(),btn=d('eaiPSubmit');if(btn.disabled)return;
try{validate(1);validate(2);renderError('');btn.disabled=true;btn.textContent='Submitting…';
var id=w.existing?.id||crypto.randomUUID(),base=w.user.id+'/'+id;
var dep=await uploadProof(c,'ea-indicator-proofs',base,d('eaiPProof').files[0])||w.existing?.deposit_proof_path||null;
var pay=w.p.access_type==='paid'?(await uploadProof(c,'ea-indicator-proofs',base,d('eaiPPayment').files[0])||w.existing?.payment_proof_path||null):null;
var row={id:id,product_id:w.p.id,user_id:w.user.id,broker:wizardBroker(true),trading_account_id:d('eaiPAccount').value.trim(),deposit_amount:Number(d('eaiPDeposit').value),deposit_proof_path:dep,payment_proof_path:pay,user_note:d('eaiPNote').value.trim(),status:'pending',updated_at:new Date().toISOString()};
var q=w.existing?await c.from('ea_indicator_requests').update(row).eq('id',id):await c.from('ea_indicator_requests').insert(row);
if(q.error)throw q.error;d('eaiModalBack')?.remove();P.wizard=null;toast('Application submitted. Track it under My Licenses.');await api.load();
}catch(e){renderError(e.message||'Could not submit request. Please try again.');btn.disabled=false;btn.textContent='Submit Application →'}
};
api._getPremiumState=function(){return P};
api.download=async function(id){
 var c=client(),r=P.requests.find(function(x){return x.id===id});
 if(!c||!r||!r.licensed_file_path||!['ready','downloaded'].includes(r.status)){toast('Your licensed file is not ready.','error');return false}
 if(r.license_expires_at&&Date.parse(r.license_expires_at)<=Date.now()){toast('License expired. Please request renewal.','error');return false}
 try{
  await window.PSPEAISaveLicensedFile(c,r);
  var now=new Date().toISOString();
  var upd=await c.from('ea_indicator_requests').update({status:'downloaded',downloaded_at:now,updated_at:now}).eq('id',id);
  if(upd.error)console.warn('File saved, but activity tracking failed:',upd.error.message);
  else{
   r.status='downloaded';r.downloaded_at=now;r.updated_at=now;
   // Rehydrate both the marketplace and premium license views without cross-scope access.
   try{await api.load()}catch(refreshErr){console.warn('License downloaded; workspace refresh pending:',refreshErr)}
  }
  return true;
 }catch(e){toast('File download failed: '+(e.message||'Please retry.'),'error');return false}
};
})();
