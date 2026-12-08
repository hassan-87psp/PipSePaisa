// Gated central mode on the existing Gold history chart instance.
// No live joining without exact source identity and a server-verified overlap.
import {createBackwardHistoryController} from './central-history-backward-controller.mjs';
const targets=['M1','M2','M3','M5','M10','M15','M30','M45','H1','H2','H3','H4','H6','H8','H12','D1','W1','MN1'];
const floor=946684800000;
export function mountCentralHistoryView({chart,series,nonce,status,resolution,older,retry,parent,win,doc}){
 let seq=0,pending=null,disposed=false,source=null,currentRows=[],generation=0,applying=false,controller=null,refreshing=false,refreshController=null,failedDirection=null,navigation=null,restoredRange=null;
 const header=resolution.parentElement.parentElement;
 const symbol=doc.createElement('input');symbol.value='XAUUSD';symbol.maxLength=32;symbol.setAttribute('aria-label','Historical instrument');header.prepend(symbol);
 const newer=doc.createElement('button');newer.textContent='Newer';newer.type='button';header.append(newer);
 const latest=doc.createElement('button');latest.textContent='Latest history';latest.type='button';header.append(latest);
 const date=doc.createElement('input');date.type='date';date.min='2000-01-01';date.max=new Date().toISOString().slice(0,10);date.setAttribute('aria-label','Historical UTC date');header.append(date);
 const seek=doc.createElement('button');seek.type='button';seek.textContent='Go to date';header.append(seek);
 const label=header.querySelector('strong');if(label)label.textContent='Central historical archive';
 const footer=doc.querySelector('footer');if(footer)footer.textContent='Historical only · approved source · continuity unverified';
 const options=targets.map(t=>{const o=doc.createElement('option');o.value=t;o.textContent=t;return o;});resolution.replaceChildren(...options);resolution.value='M5';resolution.disabled=false;retry.disabled=false;
 function cancel(){if(!pending)return;const p=pending;pending=null;clearTimeout(p.timer);p.reject(Error('Cancelled'));parent.postMessage({type:'psp-central-history-cancel',nonce,id:p.id},'*');}
 function message(event){
  if(event.source!==parent||!['https://www.pipsepaisa.com','https://pipsepaisa.com'].includes(event.origin)||event.data?.nonce!==nonce||event.data.type!=='psp-central-history-result'||event.data.id!==pending?.id)return;
  const p=pending;pending=null;clearTimeout(p.timer);if(event.data.ok)p.resolve(event.data.page);else p.reject(Error(event.data.error||'Unavailable'));
 }
 win.addEventListener('message',message);
 function request(query,signal){
  cancel();if(signal.aborted||disposed)return Promise.reject(Error('Cancelled'));
  const id=++seq;
  return new Promise((resolve,reject)=>{
   const abort=()=>{if(pending?.id===id)cancel();};
   const cleanup=fn=>value=>{signal.removeEventListener('abort',abort);fn(value);};
   pending={id,resolve:cleanup(resolve),reject:cleanup(reject),timer:setTimeout(()=>{if(pending?.id===id)cancel();},31000)};
   signal.addEventListener('abort',abort,{once:true});parent.postMessage({type:'psp-central-history-request',nonce,id,query},'*');
  });
 }
 const identity=p=>JSON.stringify([p.seriesId,p.provider,p.upstreamSource,p.sourceResolution,p.priceBasis,p.calendarId,p.origin,p.bars[0]?.sourceSymbol,p.bars[0]?.volumeType,p.bars[0]?.sourceTimezone]);
 const render=w=>{
  if(!w?.rows.length)return;
  const range=chart.timeScale().getVisibleLogicalRange(),anchor=range&&currentRows[Math.max(0,Math.min(currentRows.length-1,Math.floor(range.from)))]?.time;
  const rows=w.rows;if(currentRows.length===rows.length&&currentRows.every((r,i)=>r.time===rows[i].time&&r.open===rows[i].open&&r.high===rows[i].high&&r.low===rows[i].low&&r.close===rows[i].close))return;
  applying=true;try{const started=performance.now();series.setData(rows);if(anchor&&range){let i=rows.findIndex(r=>r.time>=anchor);if(i<0)i=rows.length-1;const span=Math.min(rows.length-1,Math.max(1,range.to-range.from)),from=Math.max(0,Math.min(rows.length-1-span,i+(range.from-Math.floor(range.from))));restoredRange={from,to:from+span};chart.timeScale().setVisibleLogicalRange(restoredRange);}else{chart.timeScale().fitContent();restoredRange=chart.timeScale().getVisibleLogicalRange();}currentRows=rows;status.dataset.centralRows=String(rows.length);status.dataset.centralFirst=String(rows[0].time);status.dataset.centralLast=String(rows.at(-1).time);status.dataset.centralRenderMs=String(performance.now()-started);}finally{applying=false;}
 };
 function publish(){
  const s=controller.stats();newer.disabled=s.forwardEnded;status.dataset.centralCachedRows=String(s.rows);status.dataset.centralCacheBytes=String(s.bytes);status.dataset.centralCachedPages=String(s.pages);if(s.rows)controller.publish(s.oldest,s.latest);
 }
 function reset(before=Math.floor(Date.now()/1000)){
  if(disposed)return;generation++;failedDirection=null;navigation=null;restoredRange=null;delete status.dataset.centralPending;delete status.dataset.centralFailedDirection;refreshController?.abort();refreshing=false;cancel();controller?.dispose();source=null;currentRows=[];delete status.dataset.centralRows;delete status.dataset.centralFirst;delete status.dataset.centralLast;delete status.dataset.centralCachedRows;delete status.dataset.centralCacheBytes;delete status.dataset.centralCachedPages;series.setData([]);
  const instrument=symbol.value.trim().toUpperCase(),target=resolution.value;
  if(!/^[A-Z0-9._-]{1,32}$/.test(instrument)||!targets.includes(target)){status.textContent='Invalid instrument or timeframe';return;}
  symbol.value=instrument;const key=instrument+':'+target,g=generation;
  controller=createBackwardHistoryController({pageSize:1000,maxPages:12,windowSize:12000,fetchPage:async({before,limit,signal})=>{
   const p=await request({symbol:instrument,target,start:floor,end:before*1000,limit,direction:'backward'},signal);
   if(g!==generation||p.symbol!==instrument||p.target!==target)throw Error('Stale page');
   if(p.bars.length){const k=identity(p);if(source!==null&&source!==k)throw Error('Source changed');source=k;}
   const bars=p.bars.map(b=>({time:b.openTime/1000,open:b.open,high:b.high,low:b.low,close:b.close}));
   return {key,before,bars,nextBefore:p.previousCursor?.time!=null?p.previousCursor.time/1000:bars[0]?.time??null,exhausted:p.previousCursor===null};
  },fetchForward:async({after,end,limit,signal})=>{
   const p=await request({symbol:instrument,target,start:after*1000,end:end*1000,limit,direction:'forward'},signal);
   if(g!==generation||p.symbol!==instrument||p.target!==target)throw Error('Stale page');
   if(p.bars.length){const k=identity(p);if(source!==null&&source!==k)throw Error('Source changed');source=k;}
   return {key,after,bars:p.bars.map(b=>({time:b.openTime/1000,open:b.open,high:b.high,low:b.low,close:b.close})),nextAfter:p.nextCursor?.time!=null?p.nextCursor.time/1000:end,exhausted:p.nextCursor===null};
  },onWindow:render,onState:s=>{if(g!==generation)return;if(s.state==='retry'){failedDirection=s.direction;status.dataset.centralFailedDirection=s.direction;}else if(s.state==='ready'||s.state==='end'){failedDirection=null;delete status.dataset.centralFailedDirection;}status.textContent=s.state==='retry'?'Historical connection unavailable · Retry':s.state==='end'?'No earlier verified page returned · continuity unverified':s.state==='loading'?'Retrieving history…':'Historical archive · continuity unverified';older.disabled=s.state==='end';}});
  controller.reset(key,before,{latestBefore:Math.floor(Date.now()/1000)});void navigate('backward');
 }
 async function navigate(direction){
  if(!controller||disposed||refreshing||navigation)return;
  const g=generation,job={direction};navigation=job;status.dataset.centralPending=direction;older.disabled=newer.disabled=true;
  try{for(let scans=0;scans<3&&g===generation&&!disposed;scans++){const r=await (direction==='backward'?controller.older():controller.newer());if(!r||r.loaded||r.ended&&direction==='backward'||r.forwardEnded&&direction==='forward')break;}if(g===generation&&!disposed){publish();if(!currentRows.length&&!failedDirection&&!controller.stats().ended)status.textContent='No closed candles in scanned windows · continue loading';}}
  finally{if(navigation===job){navigation=null;delete status.dataset.centralPending;const s=controller.stats();older.disabled=s.ended;newer.disabled=s.forwardEnded;}}
 }
 const load=()=>void navigate('backward');
 async function refreshVisible(){
  if(disposed||refreshing||failedDirection||navigation||!controller||controller.stats().pending||!currentRows.length||doc.hidden)return;
  const range=chart.timeScale().getVisibleLogicalRange(),anchor=currentRows[Math.max(0,Math.min(currentRows.length-1,Math.floor(range?.from??0)))]?.time;
  const r=controller.pageRanges().find(p=>p.first<=anchor&&anchor<=p.last);if(!r)return;
  const g=generation,active=new AbortController();refreshController=active;refreshing=true;
  try{
   // Exact existing page boundaries. A full page that grew beyond the limit
   // is not silently replaced with a truncated page.
   const p=await request({symbol:symbol.value,target:resolution.value,start:r.first*1000,end:r.before*1000,limit:1000,direction:'forward'},active.signal);
   if(g!==generation||disposed||p.nextCursor!==null||identity(p)!==source||!p.bars.length)return;
   const bars=p.bars.map(b=>({time:b.openTime/1000,open:b.open,high:b.high,low:b.low,close:b.close}));
   if(controller.refresh({before:r.before,bars}))publish();
  }catch{/* Preserve last verified view on unavailable or conflicting refresh. */}
  finally{if(refreshController===active){refreshController=null;refreshing=false;}}
 }
 const timer=win.setInterval(()=>void refreshVisible(),30000);
 const forward=()=>void navigate('forward');
 older.onclick=load;newer.onclick=forward;latest.onclick=()=>reset();seek.onclick=()=>{const t=Date.parse(date.value+'T00:00:00Z');if(!Number.isFinite(t)||t<floor||t>Date.now()){status.textContent='Choose a valid UTC date from 2000';return;}reset(Math.floor(Math.min(Date.now(),t+86400000)/1000));};retry.onclick=()=>failedDirection==='forward'?forward():failedDirection==='backward'?load():currentRows.length?void refreshVisible():reset();resolution.onchange=()=>reset();symbol.onchange=()=>reset();
 const scroll=range=>{if(applying||!range||!currentRows.length||navigation||controller?.stats().pending||refreshing||failedDirection)return;if(restoredRange){const same=Math.abs(restoredRange.from-range.from)<0.01&&Math.abs(restoredRange.to-range.to)<0.01;restoredRange=null;if(same)return;}if(range.from<200&&!controller.stats().ended)load();else if(range.to>currentRows.length-200&&!controller.stats().forwardEnded)forward();};
 chart.timeScale().subscribeVisibleLogicalRangeChange(scroll);
 reset();
 return {dispose(){disposed=true;generation++;navigation=null;win.clearInterval(timer);refreshController?.abort();cancel();controller?.dispose();win.removeEventListener('message',message);chart.timeScale().unsubscribeVisibleLogicalRangeChange?.(scroll);}};
}
