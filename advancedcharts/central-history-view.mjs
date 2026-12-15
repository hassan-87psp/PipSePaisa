// Gated central mode on the existing Gold history chart instance.
// No live joining without exact source identity and a server-verified overlap.
import {createBackwardHistoryController} from './central-history-backward-controller.mjs';
const targets=['M1','M2','M3','M5','M10','M15','M20','M30','M45','H1','H2','H3','H4','H6','H8','H12','D1','W1','MN1'];
const floor=946684800000;
export function mountCentralHistoryView({chart,series,nonce,status,resolution,older,retry,parent,win,doc,initial=null}){
 let seq=0,pending=null,disposed=false,source=null,currentRows=[],generation=0,applying=false,controller=null,refreshing=false,refreshController=null,failedDirection=null,navigation=null,restoredRange=null,entry=null,desiredViewport=null,selectionStarted=0;const retained=new Map(),cacheTTL=15000,maxInactive=4;let edgeFrame=null,edgeRange=null,rangeEvents=0,edgeChecks=0,prefetchJob=null,prefetched=false,prefetchTimer=null,prefetchAttempts=[],prefetchBlockedUntil=0,lastRange=null,velocity=0,latency=250,intent=null,hits=0,cancelled=0,warming=null,warmTimer=null;const observed=new Map();
 const header=resolution.parentElement.parentElement;
 const symbol=doc.createElement('input');symbol.value=initial&&/^[A-Z0-9._-]{1,32}$/.test(initial.symbol)?initial.symbol:'XAUUSD';symbol.maxLength=32;symbol.setAttribute('aria-label','Historical instrument');header.prepend(symbol);
 const providerSelect=doc.createElement('select');providerSelect.setAttribute('aria-label','Gold history source');for(const [value,label] of [['auto','Automatic source'],['biquote','Biquote history'],['owner-upload','Gold history 2019–2025']]){const o=doc.createElement('option');o.value=value;o.textContent=label;providerSelect.append(o);}header.append(providerSelect);
 const requestedProvider=instrument=>instrument==='XAUUSD'&&providerSelect.value!=='auto'?providerSelect.value:null;
 const providerQuery=provider=>provider?{source:provider}:{};
 const newer=doc.createElement('button');newer.textContent='Newer';newer.type='button';header.append(newer);
 const latest=doc.createElement('button');latest.textContent='Latest history';latest.type='button';header.append(latest);
 const date=doc.createElement('input');date.type='date';date.min='2000-01-01';date.max=new Date().toISOString().slice(0,10);date.setAttribute('aria-label','Historical UTC date');header.append(date);
 const seek=doc.createElement('button');seek.type='button';seek.textContent='Go to date';header.append(seek);
 const label=header.querySelector('strong');if(label)label.textContent='Central historical archive';
 const footer=doc.querySelector('footer');if(footer)footer.textContent='Historical only · source identity preserved · UTC aggregates may be incomplete';
 const provenanceLabel=doc.createElement('span');provenanceLabel.setAttribute('aria-label','Candle source');header.append(provenanceLabel);const describe=b=>b?b.provider+' · '+b.priceBasis+' · '+b.origin:'Source not reported';
 const crosshair=e=>{if(!entry||!Number.isFinite(e?.time))return;const b=entry.provenance.get(e.time);provenanceLabel.textContent=b?describe(b):'';};chart.subscribeCrosshairMove?.(crosshair);
 const options=targets.map(t=>{const o=doc.createElement('option');o.value=t;o.textContent=t;return o;});resolution.replaceChildren(...options);resolution.value=initial&&targets.includes(initial.target)?initial.target:'M5';resolution.disabled=false;retry.disabled=false;
 function cancel(){if(!pending)return;const p=pending;pending=null;clearTimeout(p.timer);p.reject(Error('Cancelled'));parent.postMessage({type:'psp-central-history-cancel',nonce,id:p.id},'*');}
 function message(event){
  if(event.source===parent&&['https://www.pipsepaisa.com','https://pipsepaisa.com'].includes(event.origin)&&event.data?.nonce===nonce&&event.data.type==='psp-central-history-offline'){offline();return;}
  if(event.source!==parent||!['https://www.pipsepaisa.com','https://pipsepaisa.com'].includes(event.origin)||event.data?.nonce!==nonce||event.data.type!=='psp-central-history-result'||event.data.id!==pending?.id)return;
  const p=pending;pending=null;clearTimeout(p.timer);if(event.data.ok){latency=Math.max(20,Math.min(2000,latency*.7+(performance.now()-p.started)*.3));p.resolve(event.data.page);}else{if(event.data.error==='Access denied'){cancelWarm();observed.clear();clearRetained();entry?.controller.dispose();entry=null;controller=null;source=null;currentRows=[];series.setData([]);delete status.dataset.centralRows;delete status.dataset.centralIdentity;status.textContent='Access denied';}p.reject(Error(event.data.error||'Unavailable'));}
 }
 win.addEventListener('message',message);
 function request(query,signal){
  cancel();if(signal.aborted||disposed)return Promise.reject(Error('Cancelled'));
  const id=++seq;
  return new Promise((resolve,reject)=>{
   const abort=()=>{if(pending?.id===id)cancel();};
   const cleanup=fn=>value=>{signal.removeEventListener('abort',abort);fn(value);};
   pending={id,started:performance.now(),resolve:cleanup(resolve),reject:cleanup(reject),timer:setTimeout(()=>{if(pending?.id===id)cancel();},31000)};
   signal.addEventListener('abort',abort,{once:true});parent.postMessage({type:'psp-central-history-request',nonce,id,query},'*');
  });
 }
 const identity=p=>p.provider==='gold-composite'?'XAUUSD:source-preserving:'+p.target:JSON.stringify([p.seriesId,p.provider,p.upstreamSource,p.sourceResolution,p.priceBasis,p.calendarId,p.origin,p.bars[0]?.sourceSymbol,p.bars[0]?.volumeType,p.bars[0]?.sourceTimezone]);
 const position=()=>{const r=chart.timeScale().getVisibleLogicalRange();if(!r||!currentRows.length)return null;const lo=Math.max(0,Math.min(currentRows.length-1,Math.floor(r.from))),hi=Math.max(lo,Math.min(currentRows.length-1,Math.ceil(r.to)));return {first:currentRows[lo].time,last:currentRows[hi].time,span:r.to-r.from,following:!!controller?.stats().forwardEnded&&r.to>=currentRows.length-1};};
 function drop(key){retained.get(key)?.controller.dispose();retained.delete(key);}
 function prune(){for(const [k,v] of retained)if(Date.now()-v.verifiedAt>cacheTTL)drop(k);while(retained.size>maxInactive)drop(retained.keys().next().value);}
 function clearRetained(){for(const k of retained.keys())drop(k);}
 const render=w=>{
  if(!w?.rows.length)return;
  const range=chart.timeScale().getVisibleLogicalRange(),anchor=range&&currentRows[Math.max(0,Math.min(currentRows.length-1,Math.floor(range.from)))]?.time;
  const rows=w.rows;if(currentRows.length===rows.length&&currentRows.every((r,i)=>r.time===rows[i].time&&r.open===rows[i].open&&r.high===rows[i].high&&r.low===rows[i].low&&r.close===rows[i].close))return;
  applying=true;try{const started=performance.now();series.setData(rows);if(desiredViewport){const v=desiredViewport;desiredViewport=null;let lo=rows.findIndex(r=>r.time>=v.first),hi=rows.findIndex(r=>r.time>=v.last);if(lo>=0&&!v.following){if(hi<0)hi=rows.length-1;const span=Math.min(rows.length-1,Math.max(1,hi-lo||v.span)),from=Math.max(0,Math.min(rows.length-1-span,lo));restoredRange={from,to:from+span};chart.timeScale().setVisibleLogicalRange(restoredRange);}else{chart.timeScale().fitContent();restoredRange=chart.timeScale().getVisibleLogicalRange();}}else if(anchor&&range){let i=rows.findIndex(r=>r.time>=anchor);if(i<0)i=rows.length-1;const span=Math.min(rows.length-1,Math.max(1,range.to-range.from)),from=Math.max(0,Math.min(rows.length-1-span,i+(range.from-Math.floor(range.from))));restoredRange={from,to:from+span};chart.timeScale().setVisibleLogicalRange(restoredRange);}else{chart.timeScale().fitContent();restoredRange=chart.timeScale().getVisibleLogicalRange();}currentRows=rows;status.dataset.centralIdentity=entry.key;provenanceLabel.textContent=entry.source?.startsWith('XAUUSD:source-preserving:')?'Gold sources · hover candle for provenance':describe(entry.provenance.get(rows.at(-1).time));if(!status.dataset.centralFirstRenderMs)status.dataset.centralFirstRenderMs=String(performance.now()-selectionStarted);status.dataset.centralRows=String(rows.length);status.dataset.centralFirst=String(rows[0].time);status.dataset.centralLast=String(rows.at(-1).time);status.dataset.centralRenderMs=String(performance.now()-started);}finally{applying=false;}
 };
 function updateStats(){
  const s=controller.stats();newer.disabled=s.forwardEnded&&prefetched!=='forward';status.dataset.centralCachedRows=String(s.rows);status.dataset.centralCacheBytes=String(s.bytes);status.dataset.centralCachedPages=String(s.pages);prune();const all=[s,...[...retained.values()].map(v=>v.controller.stats())];status.dataset.centralTotalCachedRows=String(all.reduce((n,v)=>n+v.rows,0));status.dataset.centralTotalCacheBytes=String(all.reduce((n,v)=>n+v.bytes,0));return s;
 }
 function publish(){const s=updateStats();if(s.rows)controller.publish(s.oldest,s.latest);}
 function allowed(){const net=win.navigator.connection;return !disposed&&!doc.hidden&&win.navigator.onLine!==false&&!net?.saveData&&!['slow-2g','2g','3g'].includes(net?.effectiveType)&&!(win.navigator.deviceMemory&&win.navigator.deviceMemory<=2);}
 function threshold(r){const span=Math.max(1,r.to-r.from),net=win.navigator.connection;return Math.round(Math.max(350,Math.min(800,250+span*.6+Math.min(350,velocity*(Math.max(latency,net?.rtt||0)+300)/1000))));}
 function distance(r,d){return d==='backward'?r.from:currentRows.length-1-r.to;}
 function eligible(r,d){if(!r||!d||!controller||!allowed()||navigation||refreshing||failedDirection||Date.now()<prefetchBlockedUntil)return false;const s=controller.stats(),gap=distance(r,d);return s.pages<12&&s.rows>=1000&&!(d==='backward'?s.ended:s.forwardEnded)&&gap>=200&&gap<=threshold(r);}
 function cancelWarm(){if(warmTimer!==null)win.clearTimeout(warmTimer);warmTimer=null;if(warming){const ctx=warming;warming=null;ctx.controller.dispose();cancel();delete status.dataset.centralWarm;}}
 function cancelPreload(){cancelWarm();if(prefetchTimer!==null)win.clearTimeout(prefetchTimer);prefetchTimer=null;if(prefetchJob){prefetchJob=null;controller?.pause();cancel();status.dataset.centralPrefetchCancelled=String(++cancelled);delete status.dataset.centralPrefetch;}}
 function schedulePreload(range,direction){
  if(prefetchTimer!==null||prefetchJob||prefetched||!eligible(range,direction)||controller.stats().pending)return;
  prefetchAttempts=prefetchAttempts.filter(t=>Date.now()-t<60000);if(prefetchAttempts.length>=2)return;
  cancelWarm();const g=generation;status.dataset.centralPrefetchThreshold=String(threshold(range));prefetchTimer=win.setTimeout(()=>{prefetchTimer=null;const r=chart.timeScale().getVisibleLogicalRange();if(g!==generation||intent!==direction||!eligible(r,direction)||pending||controller.stats().pending)return;
   const job={generation:g,direction,promise:null};prefetchJob=job;prefetchAttempts.push(Date.now());status.dataset.centralPrefetch='pending';status.dataset.centralPrefetchDirection=direction;job.promise=(async()=>{try{const result=await(direction==='backward'?controller.older({prefetch:true}):controller.newer());if(prefetchJob!==job||disposed||g!==generation)return;if(result?.loaded){prefetched=direction;updateStats();status.dataset.centralPrefetch='ready';}else{prefetchBlockedUntil=Date.now()+60000;status.dataset.centralPrefetch='unavailable';}}finally{if(prefetchJob===job)prefetchJob=null;}})();
  },300);
 }
 function cancelEdge(){if(edgeFrame!==null)win.cancelAnimationFrame(edgeFrame);edgeFrame=null;edgeRange=null;}
 function reset(before=Math.floor(Date.now()/1000),{switching=false}={}){
  if(disposed)return;
  const instrument=symbol.value.trim().toUpperCase(),target=resolution.value;
  if(!/^[A-Z0-9._-]{1,32}$/.test(instrument)||!targets.includes(target)){if(entry){symbol.value=entry.instrument;resolution.value=entry.target;}status.textContent='Invalid instrument or timeframe';return;}
  symbol.value=instrument;providerSelect.disabled=instrument!=='XAUUSD';const provider=requestedProvider(instrument),key=instrument+':'+target+(provider?':'+provider:''),previous=entry,viewport=position();
  if(switching&&previous?.key===key)return;
  const known=observed.get(key);if(known){known.visits++;known.last=Date.now();}
  selectionStarted=performance.now();cancelEdge();cancelPreload();prefetched=false;lastRange=null;intent=null;velocity=0;delete status.dataset.centralPrefetch;generation++;failedDirection=null;navigation=null;restoredRange=null;delete status.dataset.centralPending;delete status.dataset.centralFailedDirection;refreshController?.abort();refreshing=false;cancel();
  if(previous){previous.controller.pause();previous.viewport=viewport;if(switching&&previous.source&&previous.controller.stats().rows&&Date.now()-previous.verifiedAt<=cacheTTL){drop(previous.key);retained.set(previous.key,previous);}else previous.controller.dispose();}
  entry=null;controller=null;source=null;currentRows=[];desiredViewport=null;provenanceLabel.textContent='';
  for(const name of ['centralRows','centralFirst','centralLast','centralCachedRows','centralCacheBytes','centralCachedPages','centralIdentity','centralFirstRenderMs','centralTotalCachedRows','centralTotalCacheBytes'])delete status.dataset[name];
  prune();let saved=switching?retained.get(key):null;
  const anchor=switching&&previous?.instrument===instrument&&viewport&&!viewport.following?viewport:null;
  if(saved&&anchor){const ranges=saved.controller.pageRanges();if(!ranges.some(r=>r.first<=anchor.first&&r.last>=anchor.first)){drop(key);saved=null;}}
  if(saved){retained.delete(key);entry=saved;controller=saved.controller;source=saved.source;desiredViewport=anchor??saved.viewport;status.dataset.centralCacheHit='true';status.textContent='Historical archive · recent verified cache';publish();older.disabled=controller.stats().ended;newer.disabled=controller.stats().forwardEnded;queueWarm();return;}
  status.dataset.centralCacheHit='false';series.setData([]);status.textContent='Retrieving history…';desiredViewport=anchor;
  if(anchor)before=Math.min(before,Math.max(anchor.last+1,anchor.first+1));
  entry=makeEntry(instrument,target,before,{starter:switching,provider});controller=entry.controller;void navigate('backward');
 }
 function makeEntry(instrument,target,before,{starter=false,provider=null}={}){
  const key=instrument+':'+target+(provider?':'+provider:''),ctx={key,instrument,target,provider,source:null,verifiedAt:0,viewport:null,controller:null,revisionPages:new Map(),provenance:new Map(),starter};
  function accept(p,range){if((entry!==ctx&&warming!==ctx)||p.symbol!==instrument||p.target!==target)throw Error('Stale page');if(p.bars.length){if(provider&&p.provider!==provider)throw Error('Source mismatch');const k=identity(p);if(ctx.source!==null&&ctx.source!==k)throw Error('Source changed');if(warming===ctx&&observed.get(key)?.source!==k)throw Error('Warm source changed');ctx.source=k;if(entry===ctx){source=k;const old=observed.get(key);observed.delete(key);observed.set(key,{instrument,target,provider,source:k,visits:old?.visits??1,last:Date.now()});while(observed.size>16)observed.delete(observed.keys().next().value);}ctx.verifiedAt=Date.now();for(const b of p.bars)ctx.provenance.set(b.openTime/1000,{provider:b.provider,upstreamSource:b.upstreamSource,priceBasis:b.priceBasis,origin:b.origin,revision:b.revision,sourceSymbol:b.sourceSymbol});while(ctx.provenance.size>14000)ctx.provenance.delete(ctx.provenance.keys().next().value);const revisions=[...new Set(p.bars.map(b=>String(b.revision??'unreported')))].sort();ctx.revisionPages.set(range,{identity:k,revisions});while(ctx.revisionPages.size>12)ctx.revisionPages.delete(ctx.revisionPages.keys().next().value);}}
  ctx.controller=createBackwardHistoryController({pageSize:1000,maxPages:12,windowSize:12000,fetchPage:async({before,limit,signal})=>{
   const p=await request({symbol:instrument,target,start:floor,end:before*1000,limit:warming===ctx||ctx.starter?Math.min(200,limit):limit,direction:'backward',...providerQuery(provider)},signal);if(signal.aborted)throw Error('Cancelled');accept(p,before);ctx.starter=false;
   return {key,before,bars:p.bars.map(b=>({time:b.openTime/1000,open:b.open,high:b.high,low:b.low,close:b.close})),nextBefore:p.previousCursor?.time!=null?p.previousCursor.time/1000:p.bars[0]?.openTime/1000||null,exhausted:p.previousCursor===null};
  },fetchForward:async({after,end,limit,signal})=>{
   const p=await request({symbol:instrument,target,start:after*1000,end:end*1000,limit,direction:'forward',...providerQuery(provider)},signal);if(signal.aborted)throw Error('Cancelled');accept(p,after);
   return {key,after,bars:p.bars.map(b=>({time:b.openTime/1000,open:b.open,high:b.high,low:b.low,close:b.close})),nextAfter:p.nextCursor?.time!=null?p.nextCursor.time/1000:end,exhausted:p.nextCursor===null};
  },onWindow:w=>{if(entry===ctx)render(w);},onState:s=>{if(entry!==ctx||prefetchJob)return;if(s.state==='retry'){failedDirection=s.direction;status.dataset.centralFailedDirection=s.direction;}else if(s.state==='ready'||s.state==='end'){failedDirection=null;delete status.dataset.centralFailedDirection;}status.textContent=s.state==='retry'?'Historical connection unavailable · Retry':s.state==='end'?'No earlier verified page returned · continuity unverified':s.state==='loading'?'Retrieving history…':'Historical archive · continuity unverified';older.disabled=s.state==='end';}});
  ctx.controller.reset(key,before,{latestBefore:Math.floor(Date.now()/1000)});return ctx;
 }
 function queueWarm(){
  if(warmTimer!==null||warming||prefetchTimer!==null||prefetchJob||prefetched||!allowed()||!entry||!controller||navigation||refreshing||failedDirection)return;
  prune();const candidates=[...observed.entries()].filter(([key,x])=>key!==entry.key&&!retained.has(key)&&x.visits>=2&&Date.now()-x.last<120000&&['M1','M5','M15','H1','H4','D1'].includes(x.target)).sort((a,b)=>Number(b[1].instrument===entry.instrument)-Number(a[1].instrument===entry.instrument)||b[1].visits-a[1].visits||b[1].last-a[1].last);if(!candidates.length)return;
  const g=generation;warmTimer=win.setTimeout(async()=>{warmTimer=null;if(g!==generation||!allowed()||navigation||refreshing||pending||prefetchTimer!==null||prefetchJob||prefetched||failedDirection||Date.now()<prefetchBlockedUntil)return;
   prune();prefetchAttempts=prefetchAttempts.filter(t=>Date.now()-t<60000);if(prefetchAttempts.length>=2)return;
   const [key,info]=candidates[0];if(retained.has(key)||observed.get(key)?.source!==info.source)return;if(retained.size>=maxInactive){const victim=[...retained.keys()].find(k=>(observed.get(k)?.visits??0)<info.visits);if(!victim)return;drop(victim);}
   const ctx=makeEntry(info.instrument,info.target,Math.floor(Date.now()/1000),{provider:info.provider});warming=ctx;prefetchAttempts.push(Date.now());status.dataset.centralWarm='pending';
   try{const result=await ctx.controller.older({prefetch:true});if(warming!==ctx||g!==generation||disposed)return;if(result?.loaded&&ctx.source===info.source){retained.set(key,ctx);status.dataset.centralWarm='ready';status.dataset.centralWarmIdentity=key;warming=null;updateStats();}else{ctx.controller.dispose();prefetchBlockedUntil=Date.now()+60000;status.dataset.centralWarm='unavailable';}}finally{if(warming===ctx)warming=null;}
  },1800);
 }
 async function navigate(direction){
  if(!controller||disposed||refreshing||navigation)return;
  const g=generation;cancelWarm();if(prefetchTimer!==null){win.clearTimeout(prefetchTimer);prefetchTimer=null;}
  if(prefetchJob){if(direction===prefetchJob.direction)await prefetchJob.promise;else cancelPreload();if(disposed||g!==generation||navigation||!controller)return;}
  if(prefetched){const ready=prefetched;prefetched=false;delete status.dataset.centralPrefetch;publish();if(direction===ready){status.dataset.centralPrefetchHits=String(++hits);return;}}
  const job={direction};navigation=job;status.dataset.centralPending=direction;older.disabled=newer.disabled=true;
  try{for(let scans=0;scans<3&&g===generation&&!disposed;scans++){const r=await (direction==='backward'?controller.older():controller.newer());if(!r||r.loaded||r.ended&&direction==='backward'||r.forwardEnded&&direction==='forward')break;}if(g===generation&&!disposed&&controller){publish();if(!currentRows.length&&!failedDirection&&!controller.stats().ended)status.textContent='No closed candles in scanned windows · continue loading';}}
  finally{if(navigation===job){navigation=null;delete status.dataset.centralPending;if(!controller)return;const s=controller.stats();older.disabled=s.ended;newer.disabled=s.forwardEnded;queueWarm();}}
 }
 const load=()=>void navigate('backward');
 async function refreshVisible(){
  if(disposed||refreshing||warming||prefetchJob||failedDirection||navigation||!controller||controller.stats().pending||!currentRows.length||doc.hidden)return;
  const range=chart.timeScale().getVisibleLogicalRange(),anchor=currentRows[Math.max(0,Math.min(currentRows.length-1,Math.floor(range?.from??0)))]?.time;
  const r=controller.pageRanges().find(p=>p.first<=anchor&&anchor<=p.last);if(!r)return;
  const g=generation,active=new AbortController();refreshController=active;refreshing=true;
  try{
   // Exact existing page boundaries. A full page that grew beyond the limit
   // is not silently replaced with a truncated page.
   const p=await request({symbol:symbol.value,target:resolution.value,start:r.first*1000,end:r.before*1000,limit:1000,direction:'forward',...providerQuery(entry.provider)},active.signal);
   if(g!==generation||disposed)return;if(p.state==='permission-blocked-or-unavailable'||p.bars.length&&identity(p)!==source){clearRetained();observed.clear();reset();return;}if(p.nextCursor!==null||!p.bars.length)return;
   const bars=p.bars.map(b=>({time:b.openTime/1000,open:b.open,high:b.high,low:b.low,close:b.close}));
   if(controller.refresh({before:r.before,bars})){for(const b of p.bars)entry.provenance.set(b.openTime/1000,{provider:b.provider,upstreamSource:b.upstreamSource,priceBasis:b.priceBasis,origin:b.origin,revision:b.revision,sourceSymbol:b.sourceSymbol});while(entry.provenance.size>14000)entry.provenance.delete(entry.provenance.keys().next().value);entry.verifiedAt=Date.now();if(prefetched)updateStats();else publish();}
  }catch{/* Preserve last verified view on unavailable or conflicting refresh. */}
  finally{if(refreshController===active){refreshController=null;refreshing=false;}}
 }
 const timer=win.setInterval(()=>{prune();void refreshVisible();},30000);const visibility=()=>{if(!allowed())cancelPreload();};doc.addEventListener('visibilitychange',visibility);win.navigator.connection?.addEventListener?.('change',visibility);const offline=()=>{cancelPreload();prefetched=false;observed.clear();clearRetained();if(entry)entry.verifiedAt=0;cancel();entry?.controller.pause();status.textContent='Offline · historical snapshot';};win.addEventListener('offline',offline);
 const forward=()=>void navigate('forward');
 older.onclick=load;newer.onclick=forward;latest.onclick=()=>reset();seek.onclick=()=>{const t=Date.parse(date.value+'T00:00:00Z');if(!Number.isFinite(t)||t<floor||t>Date.now()){status.textContent='Choose a valid UTC date from 2000';return;}reset(Math.floor(Math.min(Date.now(),t+86400000)/1000));};retry.onclick=()=>failedDirection==='forward'?forward():failedDirection==='backward'?load():currentRows.length?void refreshVisible():reset();resolution.onchange=()=>reset(undefined,{switching:true});symbol.onchange=()=>reset(undefined,{switching:true});providerSelect.onchange=()=>reset();
 const scroll=range=>{
  if(disposed||applying||!range||!currentRows.length||!controller)return;
  cancelWarm();rangeEvents++;edgeRange={from:range.from,to:range.to};if(edgeFrame!==null)return;
  const g=generation;edgeFrame=win.requestAnimationFrame(()=>{
   edgeFrame=null;const r=edgeRange;edgeRange=null;if(disposed||g!==generation||!r||!controller||navigation||controller.stats().pending&&!prefetchJob||refreshing||failedDirection)return;
   edgeChecks++;status.dataset.centralRangeEvents=String(rangeEvents);status.dataset.centralEdgeChecks=String(edgeChecks);
   if(restoredRange){const same=Math.abs(restoredRange.from-r.from)<0.01&&Math.abs(restoredRange.to-r.to)<0.01;restoredRange=null;if(same)return;}
   const now=performance.now(),center=(r.from+r.to)/2;if(lastRange){const delta=center-lastRange.center;if(Math.abs(delta)>2){const next=delta<0?'backward':'forward';velocity=Math.min(3000,Math.abs(delta)*1000/Math.max(16,now-lastRange.at));if(intent&&intent!==next)cancelPreload();intent=next;}}else{intent=r.from<currentRows.length-1-r.to?'backward':'forward';}lastRange={center,at:now};
   const stats=controller.stats();if(r.from<200&&(!stats.ended||prefetched==='backward'))load();else if(r.to>currentRows.length-200&&(!stats.forwardEnded||prefetched==='forward'))forward();else{schedulePreload(r,intent);queueWarm();}
  });
 };
 chart.timeScale().subscribeVisibleLogicalRangeChange(scroll);
 reset(Number.isSafeInteger(initial?.before)?Math.min(initial.before,Math.floor(Date.now()/1000)):undefined);
 return {dispose(){disposed=true;generation++;navigation=null;cancelEdge();cancelPreload();win.clearInterval(timer);refreshController?.abort();cancel();controller?.dispose();clearRetained();doc.removeEventListener('visibilitychange',visibility);win.navigator.connection?.removeEventListener?.('change',visibility);win.removeEventListener('offline',offline);win.removeEventListener('message',message);chart.timeScale().unsubscribeVisibleLogicalRangeChange?.(scroll);chart.unsubscribeCrosshairMove?.(crosshair);}};
}
