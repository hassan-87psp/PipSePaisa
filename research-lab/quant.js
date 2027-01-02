"use strict";
const BASE='https://etfolhinohgmskbfjoyh.supabase.co';
const PUB='sb_publishable_LgmfuH2ePiY8fxNGs7nTTA_FSS_oPBw';
const root=document.getElementById('researchRoot'), panel=document.getElementById('access'), state=document.getElementById('accessState'), signIn=document.getElementById('signin'), retry=document.getElementById('retry');
let client=null, owner=null, granted=false, terminated=false, checking=false, epoch=0;
function denied(message,login=false){
 epoch++;if(granted){terminated=true;root.replaceChildren()}granted=false;owner=null;root.hidden=true;panel.hidden=false;state.textContent=message;signIn.hidden=!login;retry.hidden=login;
}
async function session(){
 const {data,error}=await client.auth.getSession();const s=data?.session;
 if(error||!s?.access_token||!s?.user?.id||s.user.is_anonymous)throw Object.assign(Error('Sign in required'),{login:true,access:true});return s;
}
async function rpc(name,body={}){
 const s=await session();if(owner&&s.user.id!==owner)throw Object.assign(Error('Account changed'),{access:true,login:true});
 const r=await fetch(BASE+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:PUB,Authorization:'Bearer '+s.access_token,'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!r.ok)throw Object.assign(Error('Request unavailable'),{access:r.status===401||r.status===403,login:r.status===401});
 return r.json();
}
async function assertOwner(){
 try{if(await rpc('psp_research_lab_access_v1')!==true)throw Object.assign(Error('Owner access required'),{access:true});}
 catch(e){if(e.access)denied(e.login?'Sign in with the owner account.':'Owner-only access denied.',!!e.login);throw e}
}
async function readBlob(key){
 if(!/^(summary|quant_index|quant_20(?:19|2[0-6])|202[56]_(map|info|rows_[0-9]{3}))$/.test(key))throw Error('Invalid report key');
 const n=epoch;try{
  const raw=await rpc('psp_research_lab_read_v1',{p_key:key});
  if(raw===null)throw Object.assign(Error('Owner access required or report unavailable'),{access:true});
  if(typeof raw!=='string'||raw.length>500000)throw Error('Invalid report response');
  const bytes=Uint8Array.from(atob(raw),c=>c.charCodeAt(0));
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const reader=stream.getReader();let size=0;const parts=[];
  for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>16000000){await reader.cancel();throw Error('Report exceeds bound')}parts.push(value)}
  const out=new Uint8Array(size);let off=0;for(const part of parts){out.set(part,off);off+=part.length}
  if(n!==epoch)throw Error('Session changed');return JSON.parse(new TextDecoder().decode(out))
 }catch(e){if(e.access)denied(e.login?'Sign in with the owner account.':'Owner-only access denied or report not available.',!!e.login);throw e}
}
async function start(){
 if(checking)return;checking=true;state.textContent='Checking owner access…';retry.hidden=true;signIn.hidden=true;const n=++epoch;
 try{
  if(terminated){location.reload();return}
  const s=await session();if(n!==epoch)return;owner=s.user.id;
  await assertOwner();const [data,index]=await Promise.all([readBlob('summary'),readBlob('quant_index')]);
  const years=Object.keys(index.years); const reports=await Promise.all(years.map(y=>readBlob('quant_'+y)));
  data.quant={index,reports:Object.fromEntries(years.map((y,i)=>[y,reports[i]]))};
  if(n!==epoch)return;
  if(!Array.isArray(data.research)||!Array.isArray(data.validation)||data.research.length!==data.validation.length||!data.tradeColumns)throw Error('Invalid report');
  mountDashboard(data);mountV6(index.v6);granted=true;root.hidden=false;panel.hidden=true;
 }catch(e){if(n===epoch)denied(e.login?'Sign in with the owner account.':e.access?'Owner-only access denied.':'Research Lab temporarily unavailable.',!!e.login)}
 finally{checking=false}
}
async function heartbeat(){if(!granted)return;try{await assertOwner()}catch(e){if(granted)denied('Could not verify owner session. Retry.');}}
retry.onclick=()=>location.reload();
if(!window.supabase?.createClient)denied('Secure authentication unavailable. Retry.');
else{
 client=window.supabase.createClient(BASE,PUB,{auth:{storageKey:'pipsepaisa-user-auth-v2',persistSession:true,autoRefreshToken:true}});
 client.auth.onAuthStateChange((event,s)=>{if(event==='SIGNED_OUT'||(owner&&s?.user?.id!==owner&&event!=='INITIAL_SESSION'))denied('Sign in with the owner account.',true);else if(event==='TOKEN_REFRESHED'&&granted)setTimeout(heartbeat,0)});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void heartbeat()});
 window.addEventListener('pagehide',e=>{if(e.persisted&&granted)denied('Session verification required.')});
 setInterval(heartbeat,60000);void start();
}

function mountDashboard(data){
const $=id=>document.getElementById(id), {index,reports}=data.quant, years=Object.keys(reports).sort(), byId=new Map(), cache=new Map();
const tfOrder=['M1','M5','M15','M30','H1','H4','D1'];
function el(tag,value,cl){const e=document.createElement(tag);if(value!==undefined)e.textContent=value;if(cl)e.className=cl;return e}
function fmt(x,d=2){return x===null||x===undefined||!Number.isFinite(x)&&typeof x==='number'?'—':typeof x==='number'?x.toLocaleString('en-US',{maximumFractionDigits:d}):String(x)}
function cls(x){return x>0?'positive':x<0?'negative':''}
function metric(label,val){const e=el('div',undefined,'metric');e.append(el('div',label,'muted'),el('strong',val));return e}
function table(container,heads,rows){const t=el('table'),h=el('thead'),r=el('tr');heads.forEach(x=>r.append(el('th',x)));h.append(r);t.append(h);const b=el('tbody');rows.forEach(row=>{const tr=el('tr');row.forEach(v=>tr.append(el('td',fmt(v))));b.append(tr)});t.append(b);container.replaceChildren(t)}
for(const y of years)for(const row of reports[y]){
 const z=Object.fromEntries(index.columns.map((k,i)=>[k,row[i]])), k=z.config;if(!byId.has(k)){const [tf,model,entry,trend,structure,dir,buffer,rr,management]=k.split('|');byId.set(k,{config:k,tf,model,entry,trend:trend==='None'?'None':trend,structure:structure==='True'?'ON':'OFF',direction:dir==='1'?'BUY':'SELL',buffer:Number(buffer),rr:Number(rr),management,stats:{}})}byId.get(k).stats[y]=z;
}
const all=[...byId.values()];
const recorded=new Set(index.available_trade_detail);
const defs=[['tf','Entry timeframe'],['model','Zone'],['entry','Entry trigger'],['trend','HTF alignment'],['direction','Side'],['structure','Structure filter'],['rr','Target RR'],['management','Trade management'],['buffer','ATR SL buffer']];
const perf=[['yearA','Primary year',years],['yearB','Comparison year',years],['minimum','Min trades / year',['0','15','30','50','100','200']],['win','Min win rate %',['0','20','30','40','50','60','70']],['pf','Min profit factor',['0','1','1.2','1.5','2']],['dd','Max drawdown R',['Any','5','10','15','20','30','50']],['streak','Max loss streak',['Any','3','5','8','10','15']],['positive','Profitable both years',['Any','Yes']],['coverage','Min tested years',['2','3','4','5','6','7','8']],['profitable','Min profitable years',['0','2','3','4','5','6','7','8']],['sort','Sort / leaderboard',['Primary net R','Comparison net R','Primary expectancy','Lowest primary drawdown','Primary win rate','Worst yearly net R','Profitable years','Total yearly net R','Primary profit factor','Lowest primary SL rate']]];
const filters={};let page=0,selected=null,filtered=[],tradeEpoch=0,loadedTrades=[],activeTradePeriod=null;
function control(parent,key,label,values){const d=el('div'),l=el('label',label),s=el('select');s.id='filter_'+key;l.htmlFor=s.id;for(const v of values){const o=el('option',v==='None'?'No HTF filter':key==='rr'&&v!=='All'?'1:'+v:v);o.value=v;s.append(o)}d.append(l,s);$(parent).append(d);filters[key]=s;s.onchange=()=>{page=0;render()}}
for(const [key,label] of defs){let values=[...new Set(all.map(x=>String(x[key])))];if(key==='tf')values=tfOrder.filter(x=>values.includes(x));if(key==='rr'||key==='buffer')values.sort((a,b)=>Number(a)-Number(b));control('filters',key,label,['All',...values])}
for(const [key,label,values] of perf)control('riskFilters',key,label,values);
function defaults(){for(const x of Object.values(filters))x.selectedIndex=0;filters.yearA.value=years.includes('2025')?'2025':years.at(-2);filters.yearB.value=years.at(-1);filters.minimum.value='30'}
defaults();
const audits=index.audit;
$('kpis').append(metric('Unique strategy configurations',fmt(all.length)),metric('Calendar years replayed',years[0]+'–'+years.at(-1)),metric('Simulated variant closes',fmt(Object.values(index.years).reduce((s,x)=>s+x.closes,0))),metric('Entry timeframes',tfOrder.filter(tf=>all.some(x=>x.tf===tf)).join(' · ')));
$('dataAudit').append(metric('M1 candles audited',fmt(audits.verified_rows)),metric('Data begins',audits.first_utc.slice(0,10)),metric('Data through',audits.last_utc.slice(0,10)),metric('Invalid / duplicate',fmt(audits.invalid_ohlcv_or_timestamp+audits.non_increasing_or_duplicate_timestamp)));
for(const [label,status] of [['OHLC / timestamp audit','Passed structural checks; calendar and provider rights pending'],['Pine parity','Pending independent exact same-feed trace comparison'],['Multi-year replay','Available years vary by timeframe; yearly reset with warm-up'],['Execution costs','M1 OHLC adverse-first; fixed cost assumption; stress on recorded trades'],['Walk-forward / locked holdout','Not run; 2025–26 already explored'],['Validation & portfolio','No live/forward validation, account-level portfolio or verified news/tick data']]){const c=el('div');c.append(el('strong',label),el('span',status,'muted'));$('researchStatus').append(c)}
function hist(x){const z=Object.values(x.stats);return {years:z.length,positive:z.filter(a=>a.net_r>0).length,sum:z.reduce((s,a)=>s+a.net_r,0),worst:Math.min(...z.map(a=>a.net_r))}}
function pair(x){return [x.stats[filters.yearA.value],x.stats[filters.yearB.value]]}
function eligible(x){if(!defs.every(([k])=>filters[k].value==='All'||String(x[k])===filters[k].value))return false;const [a,b]=pair(x);if(!a||!b)return false;const h=hist(x);if(h.years<+filters.coverage.value||h.positive<+filters.profitable.value)return false;return [a,b].every(z=>z.trades>=+filters.minimum.value&&(z.win_rate??0)>=+filters.win.value&&(+filters.pf.value===0||(z.pf!==null&&z.pf>=+filters.pf.value))&&(filters.dd.value==='Any'||z.max_dd_r<=+filters.dd.value)&&(filters.streak.value==='Any'||z.loss_streak<=+filters.streak.value)&&(filters.positive.value!=='Yes'||z.net_r>0))}
function rank(x){const [a,b]=pair(x),h=hist(x);switch(filters.sort.value){case 'Comparison net R':return b.net_r;case 'Primary expectancy':return a.avg_r??-Infinity;case 'Lowest primary drawdown':return -a.max_dd_r;case 'Primary win rate':return a.win_rate??-Infinity;case 'Worst yearly net R':return h.worst;case 'Profitable years':return h.positive;case 'Total yearly net R':return h.sum;case 'Primary profit factor':return a.pf??-Infinity;case 'Lowest primary SL rate':return a.trades?-a.sl/a.trades:-Infinity;default:return a.net_r}}
function render(){
 filtered=all.filter(eligible).sort((a,b)=>rank(b)-rank(a)||a.config.localeCompare(b.config));const ya=filters.yearA.value,yb=filters.yearB.value;
 $('comparisonTitle').textContent=ya+' vs '+yb+' comparison';
 const heads=document.querySelectorAll('#configs thead th');for(let i=8;i<18;i++)heads[i].textContent=(i<13?ya:yb)+' '+['trades','win %','net R','PF','DD R'][(i-8)%5];
 if(heads.length===18){const tr=heads[0].parentElement;tr.append(el('th','Profitable years'),el('th','Worst yearly R'))}
 $('count').textContent=fmt(filtered.length)+' of '+fmt(all.length)+' configurations · '+(ya===yb?'Same year selected':'Year pair');
 const n=Math.max(1,Math.ceil(filtered.length/35));page=Math.min(page,n-1);$('rows').replaceChildren();
 for(const x of filtered.slice(page*35,(page+1)*35)){const [a,b]=pair(x),h=hist(x),r=el('tr',undefined,'config-row'+(selected===x.config?' selected':''));r.tabIndex=0;r.setAttribute('aria-label',x.config);const vals=[x.tf,x.model,x.entry,x.trend==='None'?'—':x.trend,x.direction,'1:'+x.rr,x.structure,x.management,a.trades,a.win_rate,a.net_r,a.pf,a.max_dd_r,b.trades,b.win_rate,b.net_r,b.pf,b.max_dd_r,h.positive+'/'+h.years,h.worst];vals.forEach((v,i)=>r.append(el('td',fmt(v),[10,15,19].includes(i)?cls(v):'')));r.onclick=()=>select(x);r.onkeydown=e=>{if(e.key==='Enter')select(x)};$('rows').append(r)}
 if(!filtered.length){const r=el('tr'),c=el('td','No matches. Relax thresholds, or choose years with the requested timeframe.','empty');c.colSpan=20;r.append(c);$('rows').append(r)}
 $('pageInfo').textContent='Page '+(page+1)+' of '+n;$('prev').disabled=!page;$('next').disabled=page>=n-1;
 zones();if(selected)history(byId.get(selected));
}
function zones(){
 const zones={},cells={};for(const x of filtered){const a=pair(x)[0];for(const [obj,k] of [[zones,x.model],[cells,x.model+'|'+x.tf]]){const z=obj[k]??={sl:0,n:0};z.sl+=a.sl;z.n+=a.trades}}
 $('zoneBars').replaceChildren();for(const [k,z] of Object.entries(zones)){const p=z.n?100*z.sl/z.n:0,c=el('div',undefined,'zone'),bar=el('div',undefined,'bar'),fill=el('div');fill.style.width=p+'%';bar.append(fill);c.append(el('strong',k),bar,el('span',z.n?fmt(p,1)+'% SL outcomes':'No trades'),el('small',fmt(z.sl)+' / '+fmt(z.n)+' variant-trades'));$('zoneBars').append(c)}
 const h=$('heatmap');table(h,['Zone',...tfOrder.slice(0,6)],Object.keys(zones).map(k=>[k,...tfOrder.slice(0,6).map(tf=>{const z=cells[k+'|'+tf];return z?.n?fmt(100*z.sl/z.n,1)+'% (n='+fmt(z.n)+')':'—'})]));for(const td of h.querySelectorAll('td')){if(td.textContent.includes('%'))td.className=parseFloat(td.textContent)>60?'negative-bg':'positive-bg'}
}
function history(x){const h=hist(x);table($('historyDetail'),['Year','Trades','Win %','Net R','PF','Max DD (R)','SL','Loss streak'],years.map(y=>{const a=x.stats[y];return a?[y,a.trades,a.win_rate,a.net_r,a.pf,a.max_dd_r,a.sl,a.loss_streak]:[y,'Not tested','—','—','—','—','—','—']}));const p=el('p','Positive years '+h.positive+'/'+h.years+' · Net sum '+fmt(h.sum)+' R · Worst tested year '+fmt(h.worst)+' R. Years are independent replays; not one continuous account.','labnote');$('historyDetail').append(p)}
function select(x){
 tradeEpoch++;selected=x.config;loadedTrades=[];activeTradePeriod=null;clearRisk();const e=$('detail');e.replaceChildren(el('h2',x.tf+' · '+x.model+' · '+x.direction),el('p',x.entry+' | '+x.trend+' | Structure '+x.structure+' | '+x.buffer+' ATR | 1:'+x.rr+' | '+x.management,'muted'));const grid=el('div',undefined,'labgrid');for(const [y,a] of Object.entries(x.stats)){const c=el('div',undefined,'subtle');c.append(el('h3',y),el('p',fmt(a.net_r)+' R · '+fmt(a.win_rate)+'% wins · '+fmt(a.trades)+' trades',cls(a.net_r)),el('p','PF '+fmt(a.pf)+' · DD '+fmt(a.max_dd_r)+' R · SL/TP/BE '+a.sl+'/'+a.tp+'/'+a.be+' · Open '+a.open_at_end,'labnote'));grid.append(c)}e.append(grid);
 $('tradeRows').replaceChildren();$('tradeStatus').textContent=recorded.has($('tradePeriod').value+'/'+x.tf)?'Selected: '+x.config:'This replay has aggregate results only. Detailed records are retained for M5/M15, 2025–26.';$('loadTrades').disabled=!recorded.has($('tradePeriod').value+'/'+x.tf);render();
}
$('reset').onclick=()=>{defaults();page=0;render()};$('prev').onclick=()=>{page--;render()};$('next').onclick=()=>{page++;render()};
function csv(v){return '"'+String(v??'').replaceAll('"','""')+'"'}
$('download').onclick=()=>{const hdr=['config','tf','model','entry','trend','direction','structure','buffer','rr','management',...years.flatMap(y=>index.columns.slice(1).map(k=>y+'_'+k))];const content=hdr.map(csv).join(',')+'\n'+filtered.map(x=>hdr.map(k=>{const m=k.match(/^(20\d\d)_(.+)$/);return csv(m?x.stats[m[1]]?.[m[2]]:x[k])}).join(',')).join('\n');const u=URL.createObjectURL(new Blob([content],{type:'text/csv'})),a=el('a');a.href=u;a.download='quant_research_comparison.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
async function cached(key){if(!cache.has(key)){const value=await readBlob(key);cache.set(key,value)}return cache.get(key)}
if(window.PSPAutoResearch){
 const container=$('autoResearch');
 try{window.PSPAutoResearch.mount({container,all,recorded,assertOwner,isGranted:()=>granted&&container.isConnected,
 onSelect:config=>{const x=byId.get(config);if(x){select(x);$('detail').scrollIntoView({block:'start'})}},
 loadRecords:async(x,period,ok)=>{
  await assertOwner();if(!ok())throw Error('Stopped');
  const [info,map]=await Promise.all([cached(period+'_info'),cached(period+'_map')]);
  const ids=map[x.config]||[];if(!Number.isInteger(info.chunk_size)||info.chunk_size<=0||!Array.isArray(ids))throw Error('Invalid index');
  const chunks=[...new Set(ids.map(i=>Math.floor(i/info.chunk_size)))],loaded=new Map();
  for(let j=0;j<chunks.length;j+=4){
   if(!ok())throw Error('Stopped');
   await Promise.all(chunks.slice(j,j+4).map(async i=>{loaded.set(i,await cached(period+'_rows_'+String(i).padStart(3,'0')))}))
  }
  return ids.map(i=>{const row=loaded.get(Math.floor(i/info.chunk_size))?.[i%info.chunk_size];if(!row)throw Error('Invalid record');return Object.fromEntries(data.tradeColumns.map((k,n)=>[k,row[n]]))})
 }});}catch(e){container.textContent='Auto research is unavailable; strategy explorer remains available.'}
}else if($('autoResearch')){$('autoResearch').textContent='Auto research component unavailable. Reload to retry.'}

function clearRisk(){for(const id of ['riskMetrics','monthStats','sessionStats','monteStats'])$(id).replaceChildren();for(const id of ['equityChart','ddChart']){const c=$(id);c.getContext('2d').clearRect(0,0,c.width,c.height)}$('monteRun').disabled=true}
$('loadTrades').onclick=async()=>{
 if(!selected)return;const config=selected,x=byId.get(config),period=$('tradePeriod').value,token=++tradeEpoch;if(!recorded.has(period+'/'+x.tf))return;
 const button=$('loadTrades');button.disabled=true;$('tradeStatus').textContent='Loading private trade records…';$('tradeRows').replaceChildren();clearRisk();
 try{await assertOwner();const [info,map]=await Promise.all([cached(period+'_info'),cached(period+'_map')]);const ids=map[config]||[],chunks=[...new Set(ids.map(i=>Math.floor(i/info.chunk_size)))];const loaded=new Map(await Promise.all(chunks.map(async i=>[i,await cached(period+'_rows_'+String(i).padStart(3,'0'))])));if(token!==tradeEpoch||config!==selected||period!==$('tradePeriod').value)return;
 loadedTrades=ids.map(i=>{const row=loaded.get(Math.floor(i/info.chunk_size))?.[i%info.chunk_size];if(!row)throw Error('Invalid record');return Object.fromEntries(data.tradeColumns.map((k,n)=>[k,row[n]]))});activeTradePeriod=period;
 $('tradeStatus').textContent=fmt(ids.length)+' closed-trade records · '+period+' · '+(ids.length===x.stats[period]?.trades?'Count verified':'Count mismatch');
 if(ids.length!==x.stats[period]?.trades){loadedTrades=[];activeTradePeriod=null;return}
 $('dateFrom').value=period+'-01-01';$('dateTo').value=period==='2026'?'2026-12-15':period+'-12-31';updateRisk();
 }catch(e){if(token===tradeEpoch)$('tradeStatus').textContent=e?.access?'Owner session expired.':'Private records unavailable. Retry.'}finally{if(token===tradeEpoch)button.disabled=false}
};
$('tradePeriod').onchange=()=>{tradeEpoch++;loadedTrades=[];activeTradePeriod=null;clearRisk();$('tradeRows').replaceChildren();$('tradeStatus').textContent='Load records for the selected period.';$('loadTrades').disabled=!selected||!recorded.has($('tradePeriod').value+'/'+byId.get(selected).tf)};
function stats(p){let s=0,peak=0,dd=0,w=0,l=0,wins=0,st=0,stmax=0,eq=[0],dds=[0];for(const q of p){s+=q;peak=Math.max(peak,s);dd=Math.max(dd,peak-s);eq.push(s);dds.push(peak-s);if(q>0){w+=q;wins++}if(q<0){l-=q;st++;stmax=Math.max(stmax,st)}else st=0}return {s,dd,w,l,wins,stmax,eq,dds,pf:l?w/l:null,avg:p.length?s/p.length:null}}
function points(canvas,arr,color){const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;c.clearRect(0,0,w,h);if(arr.length<2)return;const lo=Math.min(0,...arr),hi=Math.max(0,...arr),range=hi-lo||1;for(let i=0;i<5;i++){const y=14+i*(h-30)/4;c.strokeStyle='#28384b';c.beginPath();c.moveTo(44,y);c.lineTo(w-10,y);c.stroke();c.fillStyle='#9daec2';c.font='12px system-ui';c.fillText(fmt(hi-i*range/4,1),3,y+4)}c.strokeStyle=color;c.lineWidth=2;c.beginPath();arr.forEach((v,i)=>{const x=44+i*(w-54)/(arr.length-1),y=14+(hi-v)*(h-30)/range;i?c.lineTo(x,y):c.moveTo(x,y)});c.stroke()}
const riskInputs=['dateFrom','dateTo','sessionFilter','dayFilter','outcomeFilter','costFilter'];
let sample=[];
function updateRisk(){
 if(!activeTradePeriod)return;const lo=Date.parse($('dateFrom').value+'T00:00:00Z')/1000,hi=Date.parse($('dateTo').value+'T00:00:00Z')/1000+86400,cost=+$('costFilter').value,session=$('sessionFilter').value,day=$('dayFilter').value,outcome=$('outcomeFilter').value;
 sample=loadedTrades.filter(z=>{const d=new Date(z.entry*1000);return z.entry>=lo&&z.entry<hi&&(session==='all'||Math.floor(d.getUTCHours()/8)*8===+session)&&(day==='all'||d.getUTCDay()===+day)&&(outcome==='all'||z.result===outcome)}).sort((a,b)=>a.exit-b.exit).map(z=>({...z,stress:z.gross_r-cost/z.risk}));
 $('riskMetrics').replaceChildren();$('monteStats').replaceChildren();$('monteRun').disabled=sample.length<10;
 const p=sample.map(z=>z.stress),s=stats(p),n=p.length, avg=n?s.s/n:null,sd=n>1?Math.sqrt(p.reduce((a,b)=>a+(b-avg)**2,0)/(n-1)):null,down=n?Math.sqrt(p.reduce((a,b)=>a+Math.min(b,0)**2,0)/n):null;const sorted=p.slice().sort((a,b)=>a-b),tail=sorted.slice(0,Math.max(1,Math.ceil(n*.05)));
 for(const [k,v] of [['Filtered closes',n],['Net R · scenario',s.s],['Expectancy R',s.avg],['Win %',n?100*s.wins/n:null],['Profit factor',s.pf],['Max drawdown R',s.dd],['Max loss streak',s.stmax],['Per-trade mean / SD',sd?avg/sd:null],['Per-trade downside ratio',down?avg/down:null],['Worst 5% mean R',n?tail.reduce((a,b)=>a+b,0)/tail.length:null],['Avg MAE bound R',n?sample.reduce((a,z)=>a+z.mae_bar_bound,0)/n:null],['Avg MFE bound R',n?sample.reduce((a,z)=>a+z.mfe_bar_bound,0)/n:null],['Avg duration minutes',n?sample.reduce((a,z)=>a+(z.exit-z.entry)/60,0)/n:null],['SL / TP / BE', ['SL','TP','BE'].map(k=>sample.filter(z=>z.result===k).length).join(' / ')]])$('riskMetrics').append(metric(k,fmt(v)));
 points($('equityChart'),s.eq,'#5fe0b1');points($('ddChart'),s.dds.map(v=>-v),'#e8b16b');
 function groups(key){const m=new Map();for(const z of sample){const k=key(z);if(!m.has(k))m.set(k,[]);m.get(k).push(z.stress)}return [...m].sort(([a],[b])=>a.localeCompare(b)).map(([k,p])=>{const s=stats(p);return [k,p.length,fmt(s.s),fmt(100*s.wins/p.length)+'%']})}
 table($('monthStats'),['Exit month','Trades','Net R','Win %'],groups(z=>new Date(z.exit*1000).toISOString().slice(0,7)));table($('sessionStats'),['UTC entry group','Trades','Net R','Win %'],[...groups(z=>'Session '+String(Math.floor(new Date(z.entry*1000).getUTCHours()/8)*8).padStart(2,'0')+':00'),...groups(z=>'Weekday '+['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][new Date(z.entry*1000).getUTCDay()])]);
 const frag=document.createDocumentFragment();for(const z of sample){const r=el('tr');const d=t=>new Date(t*1000).toISOString().replace('T',' ').slice(0,16);for(const v of [d(z.entry),d(z.exit),z.kind,byId.get(selected).direction,z.entry_price,z.sl,z.tp,z.exit_price,fmt(z.stress),z.result,z.partial,z.breakeven])r.append(el('td',String(v)));frag.append(r)}$('tradeRows').replaceChildren(frag);
}
riskInputs.forEach(id=>$(id).onchange=updateRisk);
$('monteRun').onclick=()=>{if(sample.length<10)return;const p=sample.map(z=>z.stress),n=p.length;let seed=123456789;const rnd=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296};const totals=[],dds=[];for(let i=0;i<1000;i++){let path=[];while(path.length<n){const start=Math.floor(rnd()*n);for(let j=0;j<5&&path.length<n;j++)path.push(p[(start+j)%n])}const s=stats(path);totals.push(s.s);dds.push(s.dd)}totals.sort((a,b)=>a-b);dds.sort((a,b)=>a-b);const q=(a,p)=>a[Math.floor(p*(a.length-1))];$('monteStats').replaceChildren();for(const [k,v] of [['5th percentile net R',q(totals,.05)],['Median net R',q(totals,.5)],['95th percentile net R',q(totals,.95)],['95th percentile drawdown R',q(dds,.95)],['Negative ending paths %',100*totals.filter(x=>x<0).length/totals.length]])$('monteStats').append(metric(k,fmt(v)))};
$('historyDetail').append(el('p','Select a configuration to view each tested year.','labnote'));$('loadTrades').disabled=true;render();
}


// Private research data is delivered exclusively inside the existing owner-checked report.
function mountV6(report){
 if(!report || !report.families) return;
 const nav=document.querySelector('nav.labnav');
 const link=document.createElement('a');link.href='#v6walkforward';link.textContent='V6 Walk-forward';nav?.append(link);
 const sec=document.createElement('section');sec.id='v6walkforward';sec.className='panel';
 function make(tag,txt,cl){const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(cl)e.className=cl;return e}
 const head=make('h2','V6 · Walk-forward optimization');sec.append(head,make('p',report.status,'warning'),make('p',report.selection+' · Data through '+report.last_data,'labnote'));
 const metrics=make('div',undefined,'grid');
 for(const [k,v] of [['Configuration slots / family',report.configuration_slots_per_family],['Signal event rows',report.event_rows],['Stop families',Object.keys(report.families).length],['Validation years','2024–2026']]){const m=make('div',undefined,'metric');m.append(make('div',k,'muted'),make('strong',typeof v==='number'?v.toLocaleString():v));metrics.append(m)}
 sec.append(metrics);
 const ctrls=make('div',undefined,'controls');ctrls.style.margin='14px 0';
 function select(label,opts){const d=make('div'),s=make('select');const id='v6'+label.replace(/\W/g,'');s.id=id;const l=make('label',label);l.htmlFor=id;d.append(l,s);opts.forEach(o=>{const x=make('option',o);x.value=o;s.append(x)});ctrls.append(d);return s}
 const family=select('Stop family',Object.keys(report.families));const period=select('Performance period',['2024-2026','2024','2025','2026']);const profile=select('Monthly and rule detail',['Frequency','Precision','Balance']);
 sec.append(ctrls);
 const summary=make('div',undefined,'scroll'),monthly=make('div',undefined,'scroll'),rules=make('div',undefined,'scroll'),vol=make('div',undefined,'scroll');sec.append(summary,make('h3','Monthly results'),monthly,make('h3','Frozen rule selection by year'),rules,make('h3','Observed M1 volatility by year'),vol);
 function num(v,d=2){return typeof v==='number'?v.toLocaleString('en-US',{maximumFractionDigits:d}):String(v??'—')}
 function table(target,headers,rows){const t=make('table'),th=make('thead'),tr=make('tr'),tb=make('tbody');headers.forEach(h=>tr.append(make('th',h)));th.append(tr);for(const row of rows){const r=make('tr');row.forEach(v=>r.append(make('td',num(v),typeof v==='number'&&v<0?'negative':'')));tb.append(r)}t.append(th,tb);target.replaceChildren(t)}
 function draw(){
  const f=report.families[family.value],p=period.value,g=profile.value;
  table(summary,['Profile','Trades','Avg monthly trades','Win %','Net pips','PF','DD pips','Avg SL pips','Positive months','Negative months','4-pip cost net','Max loss streak'],f.summary.filter(r=>r.period===p).map(r=>[r.profile,r.trades,r.trades/(p==='2024-2026'?36:12),r.win_pct,r.net_pips,r.profit_factor,r.realized_dd_pips,r.average_sl_pips,r.positive_months,r.negative_months,r.stress_net_pips,r.max_loss_streak]));
  table(monthly,['Year','Month','Net pips','Stress pips'],f.months.filter(r=>r.profile===g&&(p==='2024-2026'||String(r.year)===p)).map(r=>[r.year,r.month,r.net_pips,r.stress_net_pips]));
  const ys=p==='2024-2026'?['2024','2025','2026']:[p];
  table(rules,['Test year','Priority','TF','Zone','Entry','Side','Alignment','Structure','UTC session','Volatility','SL definition','RR','Management'],ys.flatMap(y=>(f.rules[y]?.[g]?.rules??[]).map((r,i)=>[y,i+1,r.tf,r.zone,r.entry,r.side,r.alignment,r.structure?'ON':'OFF',r.session,r.volatility,r.sl_pips!==undefined?r.sl_pips+' pips':r.atr_multiple+'× M1 ATR, cap '+r.max_sl_pips+' pips',r.rr,r.management])));
 }
 for(const s of [family,period,profile])s.onchange=draw;
 table(vol,['Year','Observed candles','Median range (pips)','90th percentile (pips)','Range ≥ 50 pips (%)'],report.volatility.map(r=>[r.year,r.rows,r.median_pips,r.p90_pips,r.pct_range_50]));
 const exp=make('button','Export V6 report JSON','primary');exp.style.width='auto';exp.style.margin='14px 0';exp.onclick=async()=>{try{await assertOwner();if(!granted)return;const u=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));const a=make('a');a.href=u;a.download='Matrix_PRO_V6_Walk_Forward.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}catch(e){if(granted)exp.textContent='Export unavailable; retry'}};
 sec.append(exp,make('h3','Methodology and limitations'));
 const ul=make('ul',undefined,'labnote');for(const x of report.limitations)ul.append(make('li',x));sec.append(ul);
 const anchor=document.getElementById('researchOverview');anchor.after(sec);draw();
}
