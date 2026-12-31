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
 if(!/^(summary|202[56]_(map|info|rows_[0-9]{3}))$/.test(key))throw Error('Invalid report key');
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
  await assertOwner();const data=await readBlob('summary');
  if(n!==epoch)return;
  if(!Array.isArray(data.research)||!Array.isArray(data.validation)||data.research.length!==data.validation.length||!data.tradeColumns)throw Error('Invalid report');
  mountDashboard(data);granted=true;root.hidden=false;panel.hidden=true;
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
const train=data.research, valid=data.validation;
const $=id=>document.getElementById(id), mapV=new Map(valid.map(x=>[x.config,x])), all=train.map(a=>({a,b:mapV.get(a.config)}));
const defs=[['tf','Entry TF'],['model','Zone model'],['entry','Execution'],['trend','HTF alignment'],['direction','Side'],['structure','Structure filter'],['rr','Final RR'],['management','Trade management'],['buffer','ATR SL buffer'],['minimum','Minimum trades'],['sort','Sort by']];
const opts={minimum:['0','15','30','50','100'],sort:['2025 net R','2025 avg R','2025 PF','2025 lowest DD','2026 net R','2026 avg R','2025 win rate']};
let page=0,selected=null,filtered=[];const pagesize=35;const filters={};
function text(el,s){el.textContent=s;return el}
function elem(tag,s,cl){let e=document.createElement(tag);if(s!==undefined)e.textContent=s;if(cl)e.className=cl;return e}
function fmt(v,dec=2){return v===null||v===undefined?'—':typeof v==='number'?v.toLocaleString('en-US',{maximumFractionDigits:dec}):String(v)}
function cls(v){return v>0?'positive':v<0?'negative':''}
function metric(label,val){const e=elem('div',undefined,'metric');e.append(elem('div',label,'muted'),elem('strong',val));return e}
$('kpis').append(metric('Configurations per period',fmt(train.length)),metric('2025 simulated closes',fmt(data.meta25.completed_trade_records)),metric('2026 simulated closes',fmt(data.meta26.completed_trade_records)),metric('Tracked entry timeframes','M5 · M15'));
for(const [key,title] of defs){let wrapper=elem('div'),lab=elem('label',title),sel=elem('select');sel.id='filter_'+key;lab.htmlFor=sel.id;let vals=opts[key]||['All',...new Set(train.map(x=>String(x[key])))];for(const v of vals){let o=elem('option',v==='true'?'ON':v==='false'?'OFF':v);o.value=v;sel.append(o)} wrapper.append(lab,sel);$('filters').append(wrapper);filters[key]=sel;sel.addEventListener('change',()=>{page=0;render()})}
filters.minimum.value='30';function matches(row){return defs.every(([k])=>k==='sort'||k==='minimum'||filters[k].value==='All'||String(row.a[k])===filters[k].value)&&row.a.trades>=Number(filters.minimum.value)&&row.b.trades>=Number(filters.minimum.value)}
function score(r){switch(filters.sort.value){case '2025 avg R':return r.a.avg_r??-Infinity;case '2025 PF':return r.a.pf??-Infinity;case '2025 lowest DD':return -r.a.max_dd_r;case '2026 net R':return r.b.net_r;case '2026 avg R':return r.b.avg_r??-Infinity;case '2025 win rate':return r.a.win_rate??-Infinity;default:return r.a.net_r}}
function render(){filtered=all.filter(matches).sort((a,b)=>score(b)-score(a));$('count').textContent=fmt(filtered.length)+' of '+fmt(all.length)+' configurations';let n=Math.max(1,Math.ceil(filtered.length/pagesize));page=Math.min(page,n-1);$('rows').replaceChildren();for(const r of filtered.slice(page*pagesize,(page+1)*pagesize)){const {a,b}=r,tr=elem('tr',undefined,'config-row'+(selected===a.config?' selected':''));tr.tabIndex=0;tr.title='Inspect configuration';const vs=[a.tf,a.model,a.entry,a.trend,a.direction,'1:'+a.rr,a.structure?'ON':'OFF',a.management,a.trades,a.win_rate,a.net_r,a.pf,a.max_dd_r,b.trades,b.win_rate,b.net_r,b.pf,b.max_dd_r];vs.forEach((v,i)=>tr.append(elem('td',fmt(v),i===10||i===15?cls(v):'')));tr.onclick=()=>select(r);tr.onkeydown=e=>{if(e.key==='Enter')select(r)};$('rows').append(tr)}if(!filtered.length){let r=elem('tr');let c=elem('td','No matching configurations. Lower minimum trades or change filters.','empty');c.colSpan=18;r.append(c);$('rows').append(r)}$('pageInfo').textContent='Page '+(page+1)+' of '+n;$('prev').disabled=page===0;$('next').disabled=page>=n-1;zones()}
function zones(){let box=$('zoneBars');box.replaceChildren();const m={};for(const r of filtered){const a=r.a;const z=m[a.model]??={sl:0,tr:0};z.sl+=a.sl;z.tr+=a.trades}for(const [k,v] of Object.entries(m)){let x=elem('div',undefined,'zone');let p=v.tr?100*v.sl/v.tr:0;const b=elem('div',undefined,'bar');let fill=elem('div');fill.style.width=p+'%';b.append(fill);x.append(elem('strong',k),b,elem('span',fmt(p,1)+'% SL outcomes'),elem('small',fmt(v.sl)+' / '+fmt(v.tr)+' variant-trades'));box.append(x)}}
function select(r){tradeEpoch++;selected=r.a.config;const e=$('detail');e.replaceChildren(elem('h2',r.a.tf+' · '+r.a.model+' · '+r.a.direction),elem('p',r.a.entry+' | '+r.a.trend+' | Structure '+(r.a.structure?'ON':'OFF')+' | SL + '+r.a.buffer+' ATR | RR 1:'+r.a.rr+' | '+r.a.management,'muted'));const x=elem('div',undefined,'split');for(const [label,z] of [['2025 research',r.a],['2026 comparison',r.b]]){const c=elem('div',undefined,'panel');c.append(elem('h3',label));for(const [key,val] of [['Trades',z.trades],['Win rate',z.win_rate===null?'—':z.win_rate+'%'],['Net R',z.net_r],['Profit factor',z.pf],['Max drawdown R',z.max_dd_r],['SL / TP / BE',z.sl+' / '+z.tp+' / '+z.be],['Max consecutive losses',z.loss_streak],['Open at period end',z.open_at_end]]){let rr=elem('div',undefined,'spread');rr.style.marginTop='8px';rr.append(elem('span',key,'muted'),elem('strong',fmt(val),key==='Net R'?cls(val):''));c.append(rr)}x.append(c)}e.append(x);$('tradeRows').replaceChildren();$('tradeStatus').textContent='Selected: '+r.a.config;render()}
$('reset').onclick=()=>{for(const [k] of defs)filters[k].selectedIndex=0;filters.minimum.value='30';page=0;render()};$('prev').onclick=()=>{page--;render()};$('next').onclick=()=>{page++;render()};
function csv(v){return '"'+String(v??'').replaceAll('"','""')+'"'}
$('download').onclick=()=>{const cols=Object.keys(train[0]);const header=cols.map(csv).concat(cols.filter(x=>x!=='config').map(x=>csv('2026_'+x)));const content=header.join(',')+'\n'+filtered.map(r=>cols.map(k=>csv(r.a[k])).concat(cols.filter(x=>x!=='config').map(k=>csv(r.b[k]))).join(',')).join('\n');const u=URL.createObjectURL(new Blob([content],{type:'text/csv'}));let a=document.createElement('a');a.href=u;a.download='matrix_filtered_comparison.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
const cache=new Map();let tradeEpoch=0;
async function cached(key){if(!cache.has(key)){const value=await readBlob(key);cache.set(key,value)}return cache.get(key)}
$('loadTrades').onclick=async()=>{
 if(!selected){$('tradeStatus').textContent='Select a configuration first.';return}
 const button=$('loadTrades'), config=selected, period=$('tradePeriod').value, token=++tradeEpoch;
 button.disabled=true;$('tradeRows').replaceChildren();$('tradeStatus').textContent='Loading private trade records…';
 try{
  await assertOwner();
  const [info, map]=await Promise.all([cached(period+'_info'),cached(period+'_map')]);
  const ids=map[config]||[];
  const chunks=[...new Set(ids.map(i=>Math.floor(i/info.chunk_size)))];
  const loaded=new Map(await Promise.all(chunks.map(async i=>[i,await cached(period+'_rows_'+String(i).padStart(3,'0'))])));
  if(token!==tradeEpoch||config!==selected||period!==$('tradePeriod').value)return;
  const frag=document.createDocumentFragment();
  for(const i of ids){
   const row=loaded.get(Math.floor(i/info.chunk_size))?.[i%info.chunk_size];if(!row)throw Error('Invalid trade record');
   const z=Object.fromEntries(data.tradeColumns.map((k,n)=>[k,row[n]]));
   for(const k of ['entry','exit'])z[k]=new Date(z[k]*1000).toISOString().replace('T',' ').slice(0,16);
   const tr=elem('tr');for(const k of ['entry','exit','kind','direction','entry_price','sl','tp','exit_price','net_r','result','partial','breakeven']){
    const val=k==='direction'?config.split('|')[5]==='1'?'BUY':'SELL':k==='net_r'?fmt(Number(z[k])):z[k];
    tr.append(elem('td',String(val),k==='net_r'?cls(Number(z[k])):''));
   }
   frag.append(tr);
  }
  $('tradeRows').append(frag);
  const expectation=(period==='2025'?train:valid).find(x=>x.config===config)?.trades;
  $('tradeStatus').textContent=fmt(ids.length)+' closed-trade records · '+period+' · '+(ids.length===expectation?'Count verified':'Count mismatch');
 }catch(e){if(token===tradeEpoch)$('tradeStatus').textContent=e?.access?'Owner session expired.':'Private trade records unavailable. Retry.'}
 finally{button.disabled=false}
};
$('tradePeriod').onchange=()=>{tradeEpoch++;$('tradeRows').replaceChildren();$('tradeStatus').textContent='Load records for the selected period.'};
render();

}
