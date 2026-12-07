(()=>{'use strict';
const CAP=100000,MAX_FILE_BYTES=32*1024*1024,MAX_DECODED_BYTES=80*1024*1024,MAX_INPUT=500000;
const widths=Object.freeze({'1':60,'5':300,'15':900,'30':1800,'60':3600,'240':14400,'D':86400});
function parseEVGoldFiles(texts,resolution){
 const width=widths[resolution];if(!width||!Array.isArray(texts)||!texts.length||texts.length>4)throw Error('Select one to four files of the same timeframe.');
 const seen=new Map();let total=0;
 for(const text of texts){if(typeof text!=='string'||text.length>MAX_DECODED_BYTES)throw Error('File exceeds size limit.');
  const data=JSON.parse(text);if(!Array.isArray(data)||!data.length)throw Error('Expected EV Trading Labs JSON candle array.');
  for(const raw of data){if(++total>MAX_INPUT)throw Error('Too many input rows. Select fewer years.');
   const [time,open,high,low,close]=Array.isArray(raw)?raw:[raw?.ts,raw?.o,raw?.h,raw?.l,raw?.c];
   if(!Number.isSafeInteger(time)||time<Date.UTC(2003,0,1)/1000||time>Math.floor(Date.now()/1000)||time%width||![open,high,low,close].every(x=>typeof x==='number'&&Number.isFinite(x)&&x>0&&x<1000000)||high<Math.max(open,low,close)||low>Math.min(open,high,close))throw Error('Invalid UTC timestamp, timeframe or bid OHLC.');
   const row={time,open,high,low,close},prior=seen.get(time);
   if(prior&&['open','high','low','close'].some(k=>prior[k]!==row[k]))throw Error('Conflicting duplicate candle.');
   seen.set(time,row);
  }
 }
 const all=[...seen.values()].sort((a,b)=>a.time-b.time);
 return {rows:all.slice(-CAP),unique:all.length,duplicates:total-all.length};
}
async function readLocalFile(file,signal){
 if(signal?.aborted)throw Error('Cancelled');
 if(file.size>MAX_FILE_BYTES)throw Error('File exceeds 32 MB compressed limit.');
 let stream=file.stream();
 if(file.name.toLowerCase().endsWith('.gz')){if(!globalThis.DecompressionStream)throw Error('Unzip the file locally and select the JSON.');stream=stream.pipeThrough(new DecompressionStream('gzip'));}
 const reader=stream.getReader(),decoder=new TextDecoder('utf-8',{fatal:true});let size=0,text='';
 const cancel=()=>{reader.cancel().catch(()=>{});};signal?.addEventListener('abort',cancel,{once:true});
 try{for(;;){const {done,value}=await reader.read();if(signal?.aborted)throw Error('Cancelled');if(done)break;size+=value.byteLength;if(size>MAX_DECODED_BYTES)throw Error('Uncompressed file exceeds limit.');text+=decoder.decode(value,{stream:true});}return text+decoder.decode();}
 finally{signal?.removeEventListener('abort',cancel);await reader.cancel().catch(()=>{});reader.releaseLock();}
}
// Extensive mode keeps compact indexed data and renders only a bounded window.
const EXT_MAX=600000,EXT_FILES=8,EXT_TOTAL_TEXT=160*1024*1024,STRIDE=5;
const yieldUI=()=>new Promise(resolve=>setTimeout(resolve,0));
function compactRow(data,i){const j=i*STRIDE;return {time:data[j],open:data[j+1],high:data[j+2],low:data[j+3],close:data[j+4]};}
async function parseCompactFiles(inputs,resolution,cap,{signal,read=readLocalFile,progress=()=>{},maxFiles=EXT_FILES}={}){
 const width=widths[resolution];if(!width||![250000,500000,600000].includes(cap)||!Array.isArray(inputs)||!inputs.length||!Number.isInteger(maxFiles)||maxFiles<1||maxFiles>24||inputs.length>maxFiles)throw Error('Too many files for the selected historical range.');
 const packed=new Float64Array(EXT_MAX*STRIDE),seen=new Map();let unique=0,total=0,textBytes=0;
 function guard(){if(signal?.aborted)throw Error('Cancelled');}
 for(let index=0;index<inputs.length;index++){
  guard();let text=await read(inputs[index],signal);guard();
  if(typeof text!=='string'||text.length>MAX_DECODED_BYTES||(textBytes+=text.length*2)>EXT_TOTAL_TEXT)throw Error('Extensive history decoded memory limit exceeded.');
  let rows=JSON.parse(text);text=null;if(!Array.isArray(rows)||!rows.length)throw Error('Expected EV Trading Labs JSON candle array.');
  for(let j=0;j<rows.length;j++){
   if(++total>EXT_MAX)throw Error('Extensive history input exceeds 600,000 rows.');
   const raw=rows[j],[time,open,high,low,close]=Array.isArray(raw)?raw:[raw?.ts,raw?.o,raw?.h,raw?.l,raw?.c];
   if(!Number.isSafeInteger(time)||time<Date.UTC(2003,0,1)/1000||time>Math.floor(Date.now()/1000)||time%width||![open,high,low,close].every(x=>typeof x==='number'&&Number.isFinite(x)&&x>0&&x<1000000)||high<Math.max(open,low,close)||low>Math.min(open,high,close))throw Error('Invalid UTC timestamp, timeframe or bid OHLC.');
   if(Number.isInteger(inputs[index]?.year)&&new Date(time*1000).getUTCFullYear()!==inputs[index].year)throw Error('Provider candle outside selected year.');
   const prior=seen.get(time);if(prior!==undefined){const p=prior*STRIDE;if(packed[p+1]!==open||packed[p+2]!==high||packed[p+3]!==low||packed[p+4]!==close)throw Error('Conflicting duplicate candle.');}
   else{const p=unique*STRIDE;packed[p]=time;packed[p+1]=open;packed[p+2]=high;packed[p+3]=low;packed[p+4]=close;seen.set(time,unique++);}
   rows[j]=null;
   if(j%8192===8191){progress({files:index+1,rows:total});await yieldUI();guard();}
  }
  rows=null;progress({files:index+1,rows:total});await yieldUI();
 }
 guard();seen.clear();const order=new Uint32Array(unique);for(let i=0;i<unique;i++)order[i]=i;order.sort((a,b)=>packed[a*STRIDE]-packed[b*STRIDE]);await yieldUI();guard();
 const count=Math.min(unique,cap),data=new Float64Array(count*STRIDE),times=new Float64Array(count);
 for(let i=0;i<count;i++){const old=order[unique-count+i]*STRIDE,j=i*STRIDE;for(let k=0;k<STRIDE;k++)data[j+k]=packed[old+k];times[i]=data[j];if(i%16384===16383){await yieldUI();guard();}}
 return {data,times,count,unique,duplicates:total-unique};
}
// UTC calendar navigation is deliberately distinct from unverified market sessions.
function lowerBound(times,t){let lo=0,hi=times.length;while(lo<hi){const m=(lo+hi)>>>1;if(times[m]<t)lo=m+1;else hi=m;}return lo;}
function utcPeriodTarget(t,kind){
 if(!Number.isFinite(t))throw Error('Invalid UTC anchor');
 if(kind==='day')return t-86400;
 if(kind==='week')return t-7*86400;
 if(kind!=='month')throw Error('Invalid calendar period');
 const d=new Date(t*1000),y=d.getUTCFullYear(),m=d.getUTCMonth()-1,last=new Date(Date.UTC(y,m+1,0)).getUTCDate();
 return Date.UTC(y,m,Math.min(d.getUTCDate(),last),d.getUTCHours(),d.getUTCMinutes(),d.getUTCSeconds())/1000;
}
function observedDateIndex(times,t,direction){
 if(!times.length||!Number.isFinite(t)||![-1,1].includes(direction))return -1;
 const start=Math.floor(t/86400)*86400;
 const i=direction<0?lowerBound(times,start)-1:lowerBound(times,start+86400);
 if(i<0||i>=times.length)return -1;
 return lowerBound(times,Math.floor(times[i]/86400)*86400);
}
function rangeIndexes(times,start,end){
 if(!times.length||!Number.isFinite(start)||!Number.isFinite(end)||end<start)throw Error('Choose a valid UTC start and end.');
 if(start<times[0]||end>times[times.length-1])throw Error('Requested UTC range is outside available imported history.');
 const first=lowerBound(times,start),last=lowerBound(times,end+1)-1;
 if(first>last||first>=times.length||last<0)throw Error('No imported candles in the requested UTC range.');
 return {first,last,count:last-first+1};
}
// Numerical reducer reused verbatim from backend lib/historical-candle-aggregation.mjs.
// The strict calendar/provenance engine is not bypassed: this is an explicitly
// observed-only private UTC view, never native-equivalent or eligible for import.
const compatibleVolume=new Set(['tick','actual','none','unknown']);
function summarizeOHLC(rows,volumeType){
 if(!Array.isArray(rows)||!rows.length||!compatibleVolume.has(volumeType))throw Error('Invalid numerical bucket');
 let high=-Infinity,low=Infinity,volume=['none','unknown'].includes(volumeType)?null:0;
 for(const r of rows){high=Math.max(high,r.high);low=Math.min(low,r.low);if(volume!==null)volume+=r.volume;}
 if(volume!==null&&!Number.isFinite(volume))throw Error('Volume overflow');
 return {open:rows[0].open,high,low,close:rows.at(-1).close,volume};
}

const viewWidths=Object.freeze({'1':60,'2':120,'3':180,'5':300,'10':600,'15':900,'30':1800,'45':2700,'60':3600,'120':7200,'180':10800,'240':14400,'360':21600,'480':28800,'720':43200,'D':86400,'W':null,'M':null});
function canView(base,target){const a=widths[base],b=viewWidths[target];return !!a&&Object.hasOwn(viewWidths,target)&&(b===null||b>=a&&b%a===0);}
function utcBucket(t,target){const w=viewWidths[target];if(w!==null)return {start:Math.floor(t/w)*w,end:(Math.floor(t/w)+1)*w};const d=new Date(t*1000);if(target==='W'){const day=Math.floor(t/86400)*86400,start=day-((d.getUTCDay()+6)%7)*86400;return {start,end:start+604800};}const y=d.getUTCFullYear(),m=d.getUTCMonth();return {start:Date.UTC(y,m,1)/1000,end:Date.UTC(y,m+1,1)/1000};}
function derivePrivateUTC(data,base,target,{asOf=Math.floor(Date.now()/1000)}={}){
 if(!(data instanceof Float64Array)||data.length%STRIDE||!data.length||data.length/STRIDE>EXT_MAX||!canView(base,target)||!Number.isSafeInteger(asOf))throw Error('Unsupported private timeframe or invalid source');
 const width=widths[base],count=data.length/STRIDE,out=new Float64Array(data.length),states=new Uint8Array(count),counts=new Uint32Array(count);let index=0,bucket=null,rows=[],last=-Infinity;
 function flush(){if(!bucket)return;const j=index*STRIDE,ohlc=summarizeOHLC(rows,'unknown');out.set([bucket.start,ohlc.open,ohlc.high,ohlc.low,ohlc.close],j);counts[index]=rows.length;
 // 1 = all fixed UTC slots present, not verified source-session completeness.
 // 0 = missing/unclosed slots or calendar/session completeness unknown.
 states[index]=target!=='D'&&target!=='W'&&target!=='M'&&bucket.end<=asOf&&rows.length===(bucket.end-bucket.start)/width&&rows[0].time===bucket.start&&rows.at(-1).time+width===bucket.end?1:0;index++;}
 for(let i=0;i<count;i++){const r=compactRow(data,i);if(!Number.isSafeInteger(r.time)||r.time<=last||r.time%width||r.time>asOf||![r.open,r.high,r.low,r.close].every(x=>Number.isFinite(x)&&x>0&&x<1000000)||r.high<Math.max(r.open,r.low,r.close)||r.low>Math.min(r.open,r.high,r.close))throw Error('Invalid private source candle');last=r.time;const b=utcBucket(r.time,target);if(!bucket||b.start!==bucket.start){flush();bucket=b;rows=[];}rows.push(r);}flush();
 const result=out.slice(0,index*STRIDE),times=new Float64Array(index);for(let i=0;i<index;i++)times[i]=result[i*STRIDE];
 return {data:result,times,count:index,states:states.slice(0,index),sourceCounts:counts.slice(0,index),completeSlots:states.slice(0,index).reduce((a,b)=>a+b,0)};
}
// Public closed-year downloads only. Private, browser-local session use; no proxy,
// credentials, permanent cache, commercial redistribution, or access-control bypass.
// Catalogue: https://evtradelabs.com/data (verified 2026-12-07).
const evCoverage=Object.freeze({XAUUSD:2003,XAGUSD:2003,EURUSD:2003,GBPUSD:2003,USDJPY:2015,EURGBP:2015,GBPJPY:2015,AUDUSD:2015,USDCHF:2015,DJ:2012,NQ:2012,SP500:2015,BTCUSD:2017,ETHUSD:2017,BRENT:2013,WTI:2013,DAX:2012,FTSE:2012,NIKKEI:2012});
const evPublicRes=Object.freeze({'5':'M5','15':'M15','60':'H1','240':'H4','D':'D1'});
const evClosedYear=2025;
function evDownloadSpec(symbol,resolution,first,last){
 if(!Object.hasOwn(evCoverage,symbol)||!Object.hasOwn(evPublicRes,resolution)||!Number.isInteger(first)||!Number.isInteger(last)||first<evCoverage[symbol]||last>Math.min(evClosedYear,new Date().getUTCFullYear()-1)||first>last)throw Error('Select a published, closed-year free history range.');
 const maxFiles=['5','15'].includes(resolution)?8:24;
 if(last-first+1>maxFiles)throw Error('Choose at most '+maxFiles+' years for this base resolution.');
 return {maxFiles,inputs:Array.from({length:last-first+1},(_,i)=>({symbol,resolution,year:first+i,url:'https://evtradelabs.com/api/simulator/data/'+symbol+'/'+evPublicRes[resolution]+'/'+(first+i)+'.json.gz'}))};
}
async function readEVPublicYear(spec,signal,{request=fetch}={}){
 const expected=evDownloadSpec(spec.symbol,spec.resolution,spec.year,spec.year).inputs[0];
 if(expected.url!==spec.url)throw Error('Unexpected provider file URL.');
 const deadline=AbortSignal.timeout(35000),combined=signal?AbortSignal.any([signal,deadline]):deadline;
 const response=await request(expected.url,{method:'GET',mode:'cors',credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',signal:combined});
 if(!response.ok||!response.body)throw Error('Provider file unavailable ('+response.status+').');
 const length=Number(response.headers.get('content-length'));if(Number.isFinite(length)&&length>MAX_FILE_BYTES)throw Error('Provider file exceeds download size limit.');
 const reader=response.body.getReader(),parts=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(combined.aborted)throw Error('Cancelled');if(done)break;size+=value.byteLength;if(size>MAX_FILE_BYTES)throw Error('Provider file exceeds download size limit.');parts.push(value);}}finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 if(size<2)throw Error('Empty provider file.');
 const blob=new Blob(parts),header=new Uint8Array(await blob.slice(0,2).arrayBuffer()),gzip=header[0]===31&&header[1]===139;
 return readLocalFile(new File([blob],expected.symbol+'-'+expected.year+(gzip?'.json.gz':'.json')),combined);
}
Object.defineProperty(globalThis,'PSPLocalGoldHistory',{value:Object.freeze({parseEVGoldFiles,parseCompactFiles,compactRow,lowerBound,utcPeriodTarget,observedDateIndex,rangeIndexes,canView,derivePrivateUTC,evDownloadSpec,readEVPublicYear}),configurable:false,writable:false});
const toggle=document.getElementById('local-import-toggle');if(!toggle||!globalThis.LightweightCharts)return;
const box=document.getElementById('local-history'),files=document.getElementById('local-files'),tf=document.getElementById('local-timeframe'),load=document.getElementById('local-load'),status=document.getElementById('local-status'),confirm=document.getElementById('local-confirm'),remote=document.getElementById('chart');
let chart=null,series=null,generation=0,timestamps=null,loadedRows=null,controller=null,compact=null,windowStart=0,windowCount=0,windowFrame=0,applyingWindow=false;
const provenance=document.getElementById('local-source-note');
const evNote='Source: EV Trading Labs / Dukascopy · imported on this device only · no upload · no live-feed merging. Use files you have rights to use.';
const mode=document.createElement('select');mode.id='local-history-capacity';mode.setAttribute('aria-label','Historical capacity');for(const [v,label] of [['100000','Standard · 100K'],['250000','Extensive · 250K'],['500000','Extensive · 500K'],['600000','Extensive · 600K']]){const option=document.createElement('option');option.value=v;option.textContent=label;mode.append(option);}const modeLabel=document.createElement('label');modeLabel.textContent='Capacity ';modeLabel.append(mode);load.before(modeLabel);
let baseData=null,baseResolution=null,baseStatus='',baseStandardRows=null,derivedState=null,archiveMeta=null,archiveSequence=0,archivePending=null,lastArchiveQuery=null,displayPrecision=3;
const view=document.createElement('select');view.id='local-view-timeframe';view.setAttribute('aria-label','Historical view timeframe');view.disabled=true;const viewLabel=document.createElement('label');viewLabel.textContent='View ';viewLabel.hidden=true;viewLabel.append(view);view.style.maxWidth='85px';toggle.before(viewLabel);
const labels={'1':'M1','2':'M2','3':'M3','5':'M5','10':'M10','15':'M15','30':'M30','45':'M45','60':'H1','120':'H2','180':'H3','240':'H4','360':'H6','480':'H8','720':'H12','D':'D1','W':'W1','M':'MN1'};
function resetViews(){archiveMeta=null;archivePending=null;lastArchiveQuery=null;clearTimeout(archiveTimer);baseData=null;baseResolution=null;baseStatus='';baseStandardRows=null;derivedState=null;view.replaceChildren();view.disabled=true;viewLabel.hidden=true;delete status.dataset.derived;delete status.dataset.uncertainBuckets;}
function configureViews(res,data,standardRows=null){baseResolution=res;baseData=data;baseStandardRows=standardRows;baseStatus=status.textContent;derivedState=null;view.replaceChildren();for(const [key,label] of Object.entries(labels)){const o=document.createElement('option');o.value=key;o.textContent=label+(key===res?' · base':'');o.title=key===res?'Original source resolution':'UTC derived, source session not verified';o.disabled=!canView(res,key);view.append(o);}view.value=res;view.disabled=false;viewLabel.hidden=false;delete status.dataset.derived;delete status.dataset.uncertainBuckets;}
view.onchange=()=>{if(archiveMeta){const target=view.value;if(target!==archiveMeta.resolution)openArchive({symbol:archiveMeta.symbol,resolution:target});return;}renderView();};
function renderView(){if(!baseData||!chart||!canView(baseResolution,view.value))return;const target=view.value;const anchor=selectedAnchor();try{const r=target===baseResolution?null:derivePrivateUTC(baseData,baseResolution,target);clearWindow();clearReadout();derivedState=r;loadedRows=null;
 if(!r&&baseStandardRows){loadedRows=baseStandardRows;timestamps=Float64Array.from(loadedRows,x=>x.time);series.setData(loadedRows);chart.timeScale().fitContent();}
 else{compact=r?r.data:baseData;timestamps=r?r.times:Float64Array.from({length:baseData.length/STRIDE},(_,i)=>baseData[i*STRIDE]);setWindow(timestamps.length-renderLimit(),{from:Math.max(0,timestamps.length-500),to:timestamps.length-1});}
 status.textContent=r?r.count.toLocaleString()+' observed UTC-derived '+labels[target]+' candles · '+r.completeSlots.toLocaleString()+' full fixed UTC slots · '+(r.count-r.completeSlots).toLocaleString()+' incomplete or session-unverified · historical only · no live merge'+(archiveMeta?' · Biquote archive / upstream '+archiveMeta.upstream:''):baseStatus;
 if(r){status.dataset.derived=target;status.dataset.uncertainBuckets=String(r.count-r.completeSlots);}else{delete status.dataset.derived;delete status.dataset.uncertainBuckets;}
 setNavigationEnabled(true);for(const e of [dateInput,rangeStart,rangeEnd]){e.min=formatDate(timestamps[0]);e.max=formatDate(timestamps[timestamps.length-1]);}navStatus.textContent='Available: '+formatDate(timestamps[0])+' to '+formatDate(timestamps[timestamps.length-1])+' UTC';if(Number.isFinite(anchor)&&anchor>=timestamps[0]&&anchor<=timestamps[timestamps.length-1])jumpTo(findNearest(anchor));else visibleRange();
 }catch(e){status.textContent=String(e.message).slice(0,140);view.value=baseResolution;}}

window.addEventListener('psp-history-theme',()=>{if(chart&&globalThis.PSPHistoryThemeOptions)chart.applyOptions(PSPHistoryThemeOptions());});
const archiveButton=document.createElement('button');archiveButton.type='button';archiveButton.id='archive-view-open';archiveButton.textContent='Biquote archive';toggle.before(archiveButton);
const archiveSymbol=document.createElement('select');archiveSymbol.id='archive-view-symbol';archiveSymbol.setAttribute('aria-label','Archive instrument');archiveSymbol.hidden=true;
for(const symbol of ['XAUUSD','EURUSD','BTCUSD','ETHUSD','US30','XRPUSD','LTCUSD','SOLUSD','BNBUSD']){const o=document.createElement('option');o.value=o.textContent=symbol;archiveSymbol.append(o);}archiveButton.before(archiveSymbol);
let archiveTimer=null;
const title=document.querySelector('header strong');
function openArchive(q){
 if(!q||!Object.hasOwn(labels,q.resolution)||![...archiveSymbol.options].some(o=>o.value===q.symbol))return;
 if(box.hidden)toggle.click();generation++;controller?.abort();controller=null;resetViews();clearWindow();clearReadout();loadedRows=null;timestamps=null;series.setData([]);setNavigationEnabled(false);
 lastArchiveQuery={symbol:q.symbol,resolution:q.resolution};
 if(title)title.textContent=q.symbol+' · Biquote archive';
 if(provenance){delete provenance.dataset.saved;delete provenance.dataset.archive;provenance.textContent='Protected Biquote archive requested · previous historical series cleared';}
 const id=++archiveSequence;archivePending={id,symbol:q.symbol,resolution:q.resolution};
 archiveSymbol.value=q.symbol;archiveSymbol.hidden=false;archiveButton.hidden=true;archiveButton.textContent='Retry archive';load.disabled=true;mode.disabled=true;view.disabled=true;archiveSymbol.disabled=true;
 status.textContent='Loading protected '+q.symbol+' '+labels[q.resolution]+' archive…';
 archiveTimer=setTimeout(()=>{if(archivePending?.id!==id)return;archivePending=null;status.textContent='Archive request timed out. Reopen the historical source to retry.';load.disabled=mode.disabled=archiveSymbol.disabled=false;archiveButton.hidden=false;view.disabled=!baseData;},45000);
 parent.postMessage({type:'psp-archive-view-request',nonce:location.hash.slice(1),id,query:{symbol:q.symbol,resolution:q.resolution}},'*');
}
archiveButton.onclick=()=>openArchive(lastArchiveQuery??{symbol:'XAUUSD',resolution:document.getElementById('resolution').value||'5'});
archiveSymbol.onchange=()=>{const q=archiveMeta??lastArchiveQuery;if(q)openArchive({symbol:archiveSymbol.value,resolution:q.resolution});};
function resetArchiveControls(){archiveSymbol.hidden=true;archiveSymbol.disabled=false;archiveButton.hidden=false;archiveButton.textContent='Biquote archive';if(title)title.textContent='XAUUSD · Historical bid';if(provenance)delete provenance.dataset.archive;}
const renderLimit=()=>globalThis.matchMedia('(max-width: 600px)').matches?6000:12000;
function getRow(i){return compact?compactRow(compact,i):loadedRows[i];}
function setWindow(start,globalRange,scheduledAt=null){if(!compact||!chart)return;const limit=renderLimit(),count=timestamps.length,next=Math.max(0,Math.min(Math.max(0,count-limit),Math.round(start)));if(windowCount&&next===windowStart){if(globalRange)chart.timeScale().setVisibleLogicalRange({from:globalRange.from-windowStart,to:globalRange.to-windowStart});return;}const started=performance.now();let prepared,updated;applyingWindow=true;try{windowStart=next;windowCount=Math.min(limit,count-next);const rows=Array.from({length:windowCount},(_,i)=>getRow(next+i));prepared=performance.now();series.setData(rows);updated=performance.now();status.dataset.windowStart=String(windowStart);status.dataset.windowCount=String(windowCount);status.dataset.accessibleCount=String(count);if(globalRange)chart.timeScale().setVisibleLogicalRange({from:globalRange.from-next,to:globalRange.to-next});}finally{applyingWindow=false;}visibleRange();if(scheduledAt!==null){const ended=performance.now();status.dataset.windowTiming=JSON.stringify({scheduleMs:started-scheduledAt,prepareMs:prepared-started,chartUpdateMs:updated-prepared,restoreMs:ended-updated,totalMs:ended-scheduledAt});}}
function windowPlan(range){if(!range||!windowCount||range.to-range.from>windowCount-800)return null;const maxStart=Math.max(0,timestamps.length-renderLimit()),edge=Math.max(400,Math.floor(windowCount*.16));let next=windowStart;if(range.from<edge&&windowStart>0)next=Math.max(0,windowStart-Math.floor(windowCount/2));else if(range.to>windowCount-edge&&windowStart<maxStart)next=Math.min(maxStart,windowStart+Math.floor(windowCount/2));if(next===windowStart)return null;const globalRange={from:range.from+windowStart,to:range.to+windowStart};const minStart=Math.max(0,Math.ceil(globalRange.to-windowCount+1)),maxSafeStart=Math.min(maxStart,Math.floor(globalRange.from));if(minStart>maxSafeStart)return null;next=Math.max(minStart,Math.min(maxSafeStart,next));return next===windowStart?null:{next,globalRange};}
function slideWindow(range){if(!compact||!range||applyingWindow||windowFrame||!windowPlan(range))return;const activeChart=chart,activeGeneration=generation,scheduledAt=performance.now();windowFrame=requestAnimationFrame(()=>{windowFrame=0;if(chart!==activeChart||generation!==activeGeneration||!compact)return;const plan=windowPlan(chart.timeScale().getVisibleLogicalRange());if(plan)setWindow(plan.next,plan.globalRange,scheduledAt);});}
function clearWindow(){if(windowFrame)cancelAnimationFrame(windowFrame);windowFrame=0;compact=null;windowStart=0;windowCount=0;for(const k of ['windowStart','windowCount','accessibleCount','windowTiming'])delete status.dataset[k];}

const nav=document.createElement('div');nav.style.cssText='display:flex;align-items:center;gap:6px;flex-wrap:wrap;padding:4px 10px';
const dateLabel=document.createElement('label');dateLabel.textContent='Go to UTC date/time ';
const dateInput=document.createElement('input');dateInput.type='datetime-local';dateInput.id='local-go-date';dateInput.step='60';dateLabel.append(dateInput);nav.append(dateLabel);
function navButton(id,text){const b=document.createElement('button');b.id=id;b.type='button';b.textContent=text;nav.append(b);return b;}
const go=navButton('local-date-go','Go'),oldest=navButton('local-date-oldest','Oldest'),latest=navButton('local-date-latest','Latest');
const period=document.createElement('select');period.id='local-nav-period';period.setAttribute('aria-label','Historical navigation');for(const [v,label] of [['','Jump backward / forward'],['observed-prev','Previous observed UTC date'],['observed-next','Next observed UTC date'],['day','Previous UTC day'],['week','Previous UTC week'],['month','Previous UTC month']]){const o=document.createElement('option');o.value=v;o.textContent=label;period.append(o);}nav.append(period);
const rangeStart=document.createElement('input'),rangeEnd=document.createElement('input');for(const [e,id,label] of [[rangeStart,'local-range-start','Range start UTC'],[rangeEnd,'local-range-end','Range end UTC']]){e.type='datetime-local';e.id=id;e.step='60';e.setAttribute('aria-label',label);const l=document.createElement('label');l.textContent=label+' ';l.append(e);nav.append(l);}
const rangeGo=navButton('local-range-go','View range');
const navStatus=document.createElement('span');navStatus.id='local-date-status';navStatus.setAttribute('role','status');nav.append(navStatus);status.before(nav);
const visible=document.createElement('div');visible.id='local-visible-range';visible.style.padding='2px 10px';status.after(visible);
const readout=document.createElement('div');readout.id='local-ohlc-readout';readout.style.padding='2px 10px';readout.setAttribute('aria-live','off');visible.after(readout);
function clearReadout(){readout.textContent='';for(const key of ['time','open','high','low','close','cursorPrice'])delete readout.dataset[key];}
function displayOHLC(row,cursorPrice){if(!row){clearReadout();return;}for(const key of ['time','open','high','low','close'])readout.dataset[key]=String(row[key]);if(Number.isFinite(cursorPrice))readout.dataset.cursorPrice=String(cursorPrice);else delete readout.dataset.cursorPrice;readout.textContent=new Date(row.time*1000).toISOString()+' · O '+row.open.toFixed(displayPrecision)+' H '+row.high.toFixed(displayPrecision)+' L '+row.low.toFixed(displayPrecision)+' C '+row.close.toFixed(displayPrecision)+(Number.isFinite(cursorPrice)?' · Cursor '+cursorPrice.toFixed(displayPrecision):'');if(derivedState){const i=lowerBound(timestamps,row.time);if(timestamps[i]===row.time)readout.textContent+=' · '+derivedState.sourceCounts[i]+' source candles · '+(derivedState.states[i]?'full UTC slots; session unverified':'incomplete/session unverified');}}
function visibleRange(){const range=chart?.timeScale().getVisibleRange();if(!range||!timestamps?.length){visible.textContent='';delete visible.dataset.first;delete visible.dataset.last;return;}const first=range.from,last=range.to;if(!Number.isFinite(first)||!Number.isFinite(last)||first>last)return;visible.dataset.first=String(first);visible.dataset.last=String(last);visible.textContent='Visible UTC: '+formatDate(first)+' — '+formatDate(last);}
function crosshairMove(event){const row=series&&event.seriesData?.get(series);if(!row||!event.point||!Number.isFinite(event.time)){clearReadout();return;}displayOHLC({...row,time:event.time},series.coordinateToPrice(event.point.y));}

function setNavigationEnabled(enabled){for(const e of [dateInput,go,oldest,latest,period,rangeStart,rangeEnd,rangeGo])e.disabled=!enabled;if(!enabled){for(const e of [dateInput,rangeStart,rangeEnd]){e.value='';e.removeAttribute('min');e.removeAttribute('max');}period.value='';navStatus.textContent='';delete navStatus.dataset.targetX;delete navStatus.dataset.targetY;}}
function formatDate(t){return new Date(t*1000).toISOString().slice(0,16);}
function jumpTo(index){if(!timestamps?.length||!chart)return;const current=chart.timeScale().getVisibleLogicalRange();const span=Math.max(20,Math.min(500,Math.round(current?current.to-current.from:120)));const selected=getRow(index),activeChart=chart;if(windowFrame){cancelAnimationFrame(windowFrame);windowFrame=0;}if(compact)setWindow(index-Math.floor(renderLimit()/2),{from:index-span/2,to:index+span/2});else chart.timeScale().setVisibleLogicalRange({from:index-span/2,to:index+span/2});dateInput.value=formatDate(selected.time);navStatus.textContent='Selected candle: '+new Date(selected.time*1000).toISOString();delete navStatus.dataset.targetX;delete navStatus.dataset.targetY;requestAnimationFrame(()=>{if(chart!==activeChart)return;visibleRange();const x=chart.timeScale().timeToCoordinate(selected.time),y=series.priceToCoordinate(selected.close);if(Number.isFinite(x)&&Number.isFinite(y)){navStatus.dataset.targetX=String(x);navStatus.dataset.targetY=String(y);chart.setCrosshairPosition(selected.close,selected.time,series);displayOHLC(selected,selected.close);}});}
function findNearest(t){let lo=0,hi=timestamps.length-1;while(lo<hi){const mid=Math.floor((lo+hi)/2);if(timestamps[mid]<t)lo=mid+1;else hi=mid;}return lo>0&&t-timestamps[lo-1]<=timestamps[lo]-t?lo-1:lo;}
go.onclick=()=>{if(!timestamps?.length)return;const t=Date.parse(dateInput.value+'Z')/1000;if(!Number.isFinite(t)||t<timestamps[0]||t>timestamps[timestamps.length-1]){navStatus.textContent='Requested UTC date is outside available imported history.';return;}jumpTo(findNearest(t));};
dateInput.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();go.click();}});
function selectedAnchor(){const t=Date.parse(dateInput.value+'Z')/1000;if(Number.isFinite(t))return t;const r=chart?.timeScale().getVisibleRange();return Number.isFinite(r?.to)?r.to:timestamps?.[timestamps.length-1];}
period.onchange=()=>{const kind=period.value;period.value='';if(!kind||!timestamps?.length||!chart)return;const anchor=selectedAnchor();let index;
 if(kind==='observed-prev'||kind==='observed-next'){index=observedDateIndex(timestamps,anchor,kind==='observed-prev'?-1:1);if(index<0){navStatus.textContent='No further observed UTC date in imported history; trading sessions are not verified.';return;}jumpTo(index);navStatus.textContent+=' · Observed UTC date, not a verified session.';return;}
 const t=utcPeriodTarget(anchor,kind);if(t<timestamps[0]||t>timestamps[timestamps.length-1]){navStatus.textContent='Requested UTC date is outside available imported history.';return;}
 jumpTo(findNearest(t));
};
rangeGo.onclick=()=>{if(!timestamps?.length||!chart)return;try{
 const start=Date.parse(rangeStart.value+'Z')/1000,end=Date.parse(rangeEnd.value+'Z')/1000,r=rangeIndexes(timestamps,start,end);
 if(windowFrame){cancelAnimationFrame(windowFrame);windowFrame=0;}
 const bounded=compact&&r.count>Math.floor(renderLimit()/2),last=bounded?Math.min(r.last,r.first+499):r.last;
 const globalRange={from:Math.max(0,r.first-1),to:Math.min(timestamps.length-1,Math.max(r.first+1,last+1))};
 if(compact)setWindow(Math.min(r.first,Math.max(0,timestamps.length-renderLimit())),globalRange);else chart.timeScale().setVisibleLogicalRange(globalRange);
 dateInput.value=formatDate(timestamps[r.first]);delete navStatus.dataset.targetX;delete navStatus.dataset.targetY;navStatus.textContent='Requested range: '+r.count.toLocaleString()+' available candles'+(bounded?' · Showing first '+(last-r.first+1).toLocaleString()+'; scroll to continue.':' · Range displayed.')+' No missing candles invented.';const activeChart=chart;requestAnimationFrame(()=>{if(chart===activeChart)visibleRange();});
 }catch(e){navStatus.textContent=e.message;}
};
oldest.onclick=()=>jumpTo(0);latest.onclick=()=>jumpTo((timestamps?.length??1)-1);setNavigationEnabled(false);
toggle.onclick=()=>{generation++;controller?.abort();controller=null;const show=box.hidden;box.hidden=!show;remote.hidden=show;archiveButton.hidden=show;for(const id of ['status','resolution','older','retry'])document.getElementById(id).hidden=show;document.querySelector('footer').hidden=show;toggle.textContent=show?'Back to server archive':'Private file history';if(show&&!chart){chart=LightweightCharts.createChart(document.getElementById('local-chart'),{autoSize:true,localization:{locale:'en-US'},timeScale:{timeVisible:true,secondsVisible:false},layout:{attributionLogo:true}});if(globalThis.PSPHistoryThemeOptions)chart.applyOptions(PSPHistoryThemeOptions());series=chart.addSeries(LightweightCharts.CandlestickSeries,{upColor:'#089981',downColor:'#f23645',borderVisible:false,wickUpColor:'#089981',wickDownColor:'#f23645',priceFormat:{type:'price',precision:3,minMove:0.001}});chart.subscribeCrosshairMove(crosshairMove);chart.timeScale().subscribeVisibleTimeRangeChange(visibleRange);chart.timeScale().subscribeVisibleLogicalRangeChange(slideWindow);}if(!show){files.value='';confirm.checked=false;evConsent.checked=false;if(chart){chart.unsubscribeCrosshairMove(crosshairMove);chart.timeScale().unsubscribeVisibleTimeRangeChange(visibleRange);chart.timeScale().unsubscribeVisibleLogicalRangeChange(slideWindow);chart.remove();}chart=null;series=null;timestamps=null;loadedRows=null;resetViews();resetArchiveControls();clearWindow();clearReadout();visibleRange(null);setNavigationEnabled(false);status.textContent='No files imported.';if(provenance){provenance.textContent=evNote;delete provenance.dataset.saved;}load.disabled=false;mode.disabled=false;}};
load.onclick=async()=>{
 if(!confirm.checked){status.textContent='Confirm the files are permitted XAUUSD data of the selected timeframe.';return;}
 archivePending=null;clearTimeout(archiveTimer);const n=++generation,selected=[...files.files],resolution=tf.value,cap=Number(mode.value),extensive=cap!==CAP;
 if(!selected.length||selected.length>(extensive?EXT_FILES:4)){status.textContent=extensive?'Select one to eight annual files.':'Select one to four annual files.';return;}
 controller?.abort();const active=new AbortController();controller=active;load.disabled=true;mode.disabled=true;view.disabled=true;status.textContent='Reading private local files…';
 try{
  if(extensive){
   const result=await parseCompactFiles(selected,resolution,cap,{signal:active.signal,progress:p=>{if(n===generation)status.textContent='Validating private candles… '+p.rows.toLocaleString();}});
   if(n!==generation)return;
   displayPrecision=3;series.applyOptions({priceFormat:{type:'price',precision:3,minMove:.001}});clearWindow();loadedRows=null;compact=result.data;timestamps=result.times;
   setWindow(timestamps.length-renderLimit(),{from:Math.max(0,timestamps.length-500),to:timestamps.length-1});
   status.textContent=result.count.toLocaleString()+' accessible / '+result.unique.toLocaleString()+' unique candles · '+renderLimit().toLocaleString()+' maximum rendered per window · '+resolution+' · UTC · bid · private, historical only';configureViews(resolution,result.data);
  }else{
   const texts=[];for(const f of selected){texts.push(await readLocalFile(f,active.signal));if(n!==generation)return;}
   const result=parseEVGoldFiles(texts,resolution);if(n!==generation)return;
   displayPrecision=3;series.applyOptions({priceFormat:{type:'price',precision:3,minMove:.001}});clearWindow();series.setData(result.rows);loadedRows=result.rows;timestamps=Float64Array.from(result.rows,r=>r.time);chart.timeScale().fitContent();
   status.textContent=result.rows.length.toLocaleString()+' displayed / '+result.unique.toLocaleString()+' unique candles · '+resolution+' · UTC · bid · private, historical only';configureViews(resolution,Float64Array.from(result.rows.flatMap(r=>[r.time,r.open,r.high,r.low,r.close])),result.rows);
  }
  archiveMeta=null;lastArchiveQuery=null;resetArchiveControls();archiveButton.hidden=true;if(provenance)provenance.textContent=evNote;setNavigationEnabled(true);for(const e of [dateInput,rangeStart,rangeEnd]){e.min=formatDate(timestamps[0]);e.max=formatDate(timestamps[timestamps.length-1]);}navStatus.textContent='Available: '+formatDate(timestamps[0])+' to '+formatDate(timestamps[timestamps.length-1])+' UTC';visibleRange();
 }catch(e){if(n===generation)status.textContent='Import rejected: '+String(e.message).slice(0,140);}
 finally{if(controller===active)controller=null;if(n===generation){load.disabled=false;mode.disabled=false;view.disabled=!baseData;}}
};
// Direct source access stays inside this owner-mounted, opaque sandbox. If the
// provider disallows CORS, show its official download route; never proxy it.
const evControls=document.createElement('div');evControls.style.cssText='display:flex;gap:6px;flex-wrap:wrap;align-items:center;padding:6px 10px;border-top:1px solid currentColor';
const evTitle=document.createElement('strong');evTitle.textContent='Free private history';evControls.append(evTitle);
const evSymbol=document.createElement('select');evSymbol.id='ev-public-symbol';evSymbol.setAttribute('aria-label','Free history instrument');
for(const symbol of Object.keys(evCoverage)){const o=document.createElement('option');o.value=o.textContent=symbol;evSymbol.append(o);}evControls.append(evSymbol);
const evTF=document.createElement('select');evTF.id='ev-public-timeframe';evTF.setAttribute('aria-label','Free history base timeframe');
for(const [v,label] of Object.entries(evPublicRes)){const o=document.createElement('option');o.value=v;o.textContent=label;evTF.append(o);}evTF.value='240';evControls.append(evTF);
const evFirst=document.createElement('input'),evLast=document.createElement('input');
for(const [e,id,label] of [[evFirst,'ev-public-first','From year'],[evLast,'ev-public-last','To year']]){e.type='number';e.id=id;e.setAttribute('aria-label',label);e.style.width='80px';e.step='1';const l=document.createElement('label');l.textContent=label+' ';l.append(e);evControls.append(l);}
function resetEVYears(){const start=evCoverage[evSymbol.value];for(const e of [evFirst,evLast]){e.min=String(start);e.max=String(evClosedYear);}evLast.value=String(evClosedYear);evFirst.value=String(['5','15'].includes(evTF.value)?Math.max(start,evClosedYear-7):start);}
evSymbol.onchange=evTF.onchange=resetEVYears;resetEVYears();
const evConsent=document.createElement('input');evConsent.type='checkbox';evConsent.id='ev-public-consent';const evConsentLabel=document.createElement('label');evConsentLabel.append(evConsent,document.createTextNode(' Permitted private use'));evControls.append(evConsentLabel);
const evLoad=document.createElement('button');evLoad.type='button';evLoad.id='ev-public-load';evLoad.textContent='Load free history';evControls.append(evLoad);
const evCancel=document.createElement('button');evCancel.type='button';evCancel.textContent='Cancel';evCancel.disabled=true;evControls.append(evCancel);
const evInfo=document.createElement('span');evInfo.textContent='EV Trading Labs / Dukascopy · historical bid · session only · M1/current year require provider account.';evControls.append(evInfo);
status.before(evControls);
evCancel.onclick=()=>controller?.abort();
evLoad.onclick=async()=>{
 if(!evConsent.checked){status.textContent='Confirm permitted private use before downloading.';return;}
 let spec;const symbol=evSymbol.value,resolution=evTF.value;
 try{spec=evDownloadSpec(symbol,resolution,Number(evFirst.value),Number(evLast.value));}catch(e){status.textContent=e.message;return;}
 const n=++generation;controller?.abort();const active=new AbortController();controller=active;resetViews();resetArchiveControls();clearWindow();clearReadout();loadedRows=null;timestamps=null;series.setData([]);setNavigationEnabled(false);
 evLoad.disabled=true;evCancel.disabled=false;load.disabled=true;mode.disabled=true;if(title)title.textContent=symbol+' · EV private history';
 if(provenance){delete provenance.dataset.saved;delete provenance.dataset.archive;provenance.textContent='Source: EV Trading Labs / Dukascopy · requested private historical bid data · no upload or live merge.';}
 status.textContent='Downloading free '+symbol+' '+evPublicRes[resolution]+' history…';
 try{
  const result=await parseCompactFiles(spec.inputs,resolution,600000,{signal:active.signal,maxFiles:spec.maxFiles,read:async(input,signal)=>{if(n!==generation)throw Error('Cancelled');status.textContent='Downloading '+symbol+' '+evPublicRes[resolution]+' '+input.year+'…';return readEVPublicYear(input,signal);},progress:p=>{if(n===generation)status.textContent='Validating '+symbol+' · '+p.rows.toLocaleString()+' candles…';}});
  if(n!==generation||active.signal.aborted)return;
  displayPrecision=3;for(let i=0;i<result.data.length;i+=5)for(let j=1;j<=4;j++){const [mantissa,exponent]=String(result.data[i+j]).toLowerCase().split('e');displayPrecision=Math.min(8,Math.max(displayPrecision,(mantissa.split('.')[1]?.length??0)-Number(exponent??0)));}
  series.applyOptions({priceFormat:{type:'price',precision:displayPrecision,minMove:10**(-displayPrecision)}});
  compact=result.data;timestamps=result.times;setWindow(timestamps.length-renderLimit(),{from:Math.max(0,timestamps.length-500),to:timestamps.length-1});
  status.textContent=result.count.toLocaleString()+' accessible / '+result.unique.toLocaleString()+' unique '+symbol+' '+evPublicRes[resolution]+' candles · UTC · bid · private, historical only';
  configureViews(resolution,result.data);setNavigationEnabled(true);for(const e of [dateInput,rangeStart,rangeEnd]){e.min=formatDate(timestamps[0]);e.max=formatDate(timestamps[timestamps.length-1]);}navStatus.textContent='Available: '+formatDate(timestamps[0])+' to '+formatDate(timestamps[timestamps.length-1])+' UTC';visibleRange();
 }catch(e){if(n===generation)status.textContent=active.signal.aborted?'Download cancelled.':'Free history unavailable: '+String(e.message).slice(0,100)+'. Use the official EV Trading Labs download page and permitted local files if browser access is restricted.';}
 finally{if(controller===active)controller=null;evLoad.disabled=false;evCancel.disabled=true;if(n===generation){load.disabled=mode.disabled=false;view.disabled=!baseData;}}
};
window.addEventListener('message',event=>{
 const nonce=location.hash.slice(1),m=event.data;
 if(event.source!==parent||!['https://www.pipsepaisa.com','https://pipsepaisa.com'].includes(event.origin)||!nonce||m?.nonce!==nonce)return;
 if(m.type==='psp-archive-view-start'){openArchive(m.query);return;}
 if(m.type==='psp-archive-view-clear'){if((archiveMeta||archivePending)&&!box.hidden)toggle.click();return;}
 if(m.type==='psp-archive-view-result'){
  const pending=archivePending;if(!pending||m.id!==pending.id)return;archivePending=null;clearTimeout(archiveTimer);load.disabled=mode.disabled=archiveSymbol.disabled=false;
  if(!m.ok){status.textContent=String(m.error||'Archive unavailable').slice(0,140);archiveButton.hidden=false;view.disabled=!baseData;return;}
  try{
   const meta=m.metadata,data=m.data;if(meta?.symbol!==pending.symbol||meta.resolution!==pending.resolution||meta.provider!=='biquote'||meta.priceBasis!=='provider-ohlc'||meta.timezone!=='UTC'||typeof meta.upstream!=='string'||!(data instanceof Float64Array)||data.length!==meta.count*5||!Number.isInteger(meta.count)||meta.count<1||meta.count>100001||!canView(meta.base,meta.resolution))throw Error('Invalid protected archive identity');
   // Validate full base data without altering source. For original daily rows
   // do not classify broker-session completeness from a UTC calendar.
   const width=widths[meta.base];let previous=-Infinity,precision=3;for(let i=0;i<meta.count;i++){const r=compactRow(data,i);if(!Number.isSafeInteger(r.time)||r.time<=previous||r.time%width||![r.open,r.high,r.low,r.close].every(x=>Number.isFinite(x)&&x>0&&x<1000000)||r.high<Math.max(r.open,r.low,r.close)||r.low>Math.min(r.open,r.high,r.close))throw Error('Invalid archive candles');previous=r.time;for(const p of [r.open,r.high,r.low,r.close]){const [mantissa,exponent]=String(p).toLowerCase().split('e');precision=Math.min(8,Math.max(precision,(mantissa.split('.')[1]?.length??0)-Number(exponent??0)));}}
   clearWindow();clearReadout();loadedRows=null;displayPrecision=precision;series.applyOptions({priceFormat:{type:'price',precision,minMove:10**(-precision)}});compact=data;timestamps=Float64Array.from({length:meta.count},(_,i)=>data[i*5]);
   status.textContent=meta.count.toLocaleString()+' genuine archived '+meta.symbol+' '+labels[meta.base]+' candles · Biquote · upstream '+meta.upstream+' · underlying basis unknown · historical only'+(meta.pageLimitReached?' · bounded request limit reached':'');
   configureViews(meta.base,data);archiveMeta=meta;archiveSymbol.value=meta.symbol;archiveSymbol.hidden=false;archiveButton.hidden=true;if(title)title.textContent=meta.symbol+' · Biquote archive';
   for(const o of view.options){o.disabled=false;o.textContent=labels[o.value];}
   if(provenance){delete provenance.dataset.saved;provenance.dataset.archive='true';provenance.textContent='Source: Biquote protected archive · upstream '+meta.upstream+' · provider OHLC; underlying basis unknown · no live merge or persistence';}
   setWindow(timestamps.length-renderLimit(),{from:Math.max(0,timestamps.length-500),to:timestamps.length-1});setNavigationEnabled(true);for(const e of [dateInput,rangeStart,rangeEnd]){e.min=formatDate(timestamps[0]);e.max=formatDate(timestamps[timestamps.length-1]);}
   view.value=meta.resolution;if(meta.base!==meta.resolution)renderView();else navStatus.textContent='Available: '+formatDate(timestamps[0])+' to '+formatDate(timestamps[timestamps.length-1])+' UTC';
  }catch(e){status.textContent=String(e.message).slice(0,140);archiveButton.hidden=false;view.disabled=!baseData;}return;
 }
 if(m.type==='psp-saved-history-clear'){if(provenance?.dataset.saved==='true'&&!box.hidden){toggle.click();delete provenance.dataset.saved;}return;}
 if(m.type!=='psp-saved-history-open')return;
 try{
  const meta=m.metadata,data=m.data,width=widths[meta?.resolution]??(meta?.resolution==='30'?1800:0);
  if(meta?.instrument!=='XAUUSD'||meta.provider!=='owner-created'||meta.rights!=='owner-declared-private-persistence'||meta.priceBasis!=='bid'||meta.timezone!=='UTC'||!width||!(data instanceof Float64Array)||data.length!==meta.count*5||!Number.isInteger(meta.count)||meta.count<1||meta.count>500000||data[0]!==meta.earliest||data[data.length-5]!==meta.latest)throw Error('Invalid saved history identity.');
  const times=new Float64Array(meta.count);let prior=0;for(let i=0;i<meta.count;i++){const j=i*5,t=data[j],o=data[j+1],h=data[j+2],l=data[j+3],c=data[j+4];if(!Number.isSafeInteger(t)||t<=prior||t%width||t>Math.floor(Date.now()/1000)||![o,h,l,c].every(x=>Number.isFinite(x)&&x>0&&x<1000000)||h<Math.max(o,l,c)||l>Math.min(o,h,c))throw Error('Invalid saved candles.');times[i]=t;prior=t;}
  generation++;controller?.abort();controller=null;if(box.hidden)toggle.click();
  displayPrecision=3;series.applyOptions({priceFormat:{type:'price',precision:3,minMove:.001}});clearWindow();loadedRows=null;compact=data;timestamps=times;tf.value=meta.resolution;files.value='';confirm.checked=false;load.disabled=false;mode.disabled=false;
  setWindow(timestamps.length-renderLimit(),{from:Math.max(0,timestamps.length-500),to:timestamps.length-1});
  if(provenance){provenance.textContent='Source: owner-created, owner-declared rights · encrypted browser cache · historical bid only · no live merge';provenance.dataset.saved='true';}
  status.textContent=meta.count.toLocaleString()+' accessible saved candles · '+meta.resolution+' · UTC · bid · private historical only';configureViews(meta.resolution,data);archiveMeta=null;lastArchiveQuery=null;resetArchiveControls();archiveButton.hidden=true;setNavigationEnabled(true);for(const e of [dateInput,rangeStart,rangeEnd]){e.min=formatDate(times[0]);e.max=formatDate(times[times.length-1]);}navStatus.textContent='Available: '+formatDate(times[0])+' to '+formatDate(times[times.length-1])+' UTC';visibleRange();
 }catch(e){status.textContent=String(e.message).slice(0,140);}
});
})();