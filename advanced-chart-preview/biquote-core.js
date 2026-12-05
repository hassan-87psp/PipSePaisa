/* Shared Biquote protocol and read-only REST transport. Classic script for opaque-origin sandbox; side-effect import for internal ESM. No credentials or user state. */
(()=>{'use strict';
const intervals=Object.freeze({'1':'1m','5':'5m','15':'15m','30':'30m','60':'1h','240':'4h','D':'1d'});
const durations={'1m':60000,'5m':300000,'15m':900000,'30m':1800000,'1h':3600000,'4h':14400000,'1d':86400000};
const historyCaps=Object.freeze({'1m':300,'5m':288,'15m':192,'30m':192,'1h':168,'4h':180,'1d':500});
function symbolName(symbol){if(typeof symbol!=='string'||! /^[A-Z0-9._-]{1,32}$/.test(symbol))throw new Error('Invalid symbol');return symbol;}
function timeframe(resolution){if(!Object.hasOwn(intervals,resolution))throw new Error('Unsupported timeframe');return intervals[resolution];}
function bar(row,interval){
 const openTime=parseProviderTime(row.openTime),{open,high,low,close}=row;
 const volume=row.tickVolume??row.volume;
 if(!Number.isSafeInteger(openTime)||![open,high,low,close,volume].every(Number.isFinite)||low<=0||low>Math.min(open,close,high)||high<Math.max(open,close,low)||volume<0)throw new Error('Invalid provider candle');
 return {openTime,closeTime:openTime+durations[interval]-1,open,high,low,close,volume,isOpen:row.isOpen===true,volumeType:row.tickVolume!=null?'tick':'unknown',tickVolume:row.tickVolume??null,actualVolume:null,originalOpenTime:row.openTime,source:typeof row.source==='string'?row.source:null};
}
// Provider's timestamp is ISO 8601 UTC; MT5 display field "time" has no timezone.
function parseProviderTime(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i.test(value))return NaN;
 return Date.parse(value);
}
function normalizeTick(row,symbol){
 if(!row||row.symbol!==symbol)return null;
 const {bid,ask}=row,timestamp=parseProviderTime(row.timestamp);
 const time=row.lastQuoteAt==null?timestamp:parseProviderTime(row.lastQuoteAt);
 if(![bid,ask,timestamp,time].every(Number.isFinite)||bid<=0||ask<bid)return null;
 const quoteAgeSeconds=typeof row.quoteAgeSeconds==='number'&&Number.isFinite(row.quoteAgeSeconds)&&row.quoteAgeSeconds>=0?row.quoteAgeSeconds:null;
 const marketState=typeof row.marketState==='string'?row.marketState.toLowerCase():null;
 return {symbol,time,bid,ask,mid:bid+(ask-bid)/2,originalTimestamp:row.lastQuoteAt??row.timestamp,providerTimestamp:row.timestamp,timestampProvenance:row.lastQuoteAt==null?'provider-timestamp':'last-quote-at',reportedLast:Number.isFinite(row.last)&&row.last>0?row.last:null,source:typeof row.source==='string'?row.source:null,assetType:typeof row.type==='string'?row.type:null,stale:row.stale===true,marketState,quoteAgeSeconds};
}
function isFreshQuote(q,now,maxAgeMs=15000){
 return Number.isFinite(q.time)&&q.time<=now+10000&&now-q.time<=maxAgeMs&&!q.stale&&(q.marketState===null||q.marketState==='open')&&(q.quoteAgeSeconds===null||q.quoteAgeSeconds*1000<=maxAgeMs);
}
// Provider history is a rolling window. Closed bars take precedence over open duplicates.
function normalizeHistory(raw,interval,now){
 const unique=new Map();let rejected=0;
 for(const row of raw){
  try{
   const c=bar(row,interval);
   if(c.openTime>now+10000)throw new Error('Future candle');
   const prior=unique.get(c.openTime);
   if(!prior||(prior.isOpen&&!c.isOpen)||(prior.isOpen===c.isOpen&&c.volume>=prior.volume))unique.set(c.openTime,c);
  }catch(e){rejected++;}
 }
 if(!unique.size||rejected>Math.max(2,raw.length*0.05))throw new Error('Invalid provider OHLC response');
 return [...unique.values()].sort((a,b)=>a.openTime-b.openTime);
}
// Mid-price candle aggregation, no synthetic bars across gaps.
function applyTick(previous,tick,resolution){
 const interval=timeframe(resolution),width=durations[interval],openTime=Math.floor(tick.time/width)*width;
 if(previous&&(openTime<previous.openTime||(openTime===previous.openTime&&!previous.isOpen)||previous.provider&&tick.provider&&previous.provider!==tick.provider||previous.instrument&&tick.instrument&&previous.instrument!==tick.instrument))return previous;
 if(!previous||openTime>previous.openTime)return {openTime,closeTime:openTime+width-1,open:tick.mid,high:tick.mid,low:tick.mid,close:tick.mid,volume:1,isOpen:true,partial:true,...(tick.provider?{provider:tick.provider,instrument:tick.instrument,providerSymbol:tick.providerSymbol,symbol:tick.symbol,resolution,timeframe:globalThis.PSPMarketData.TF[resolution],priceBasis:'midpoint-derived',volumeType:'local-observation',tickVolume:null,actualVolume:null,aggregationProvenance:'local-midpoint-observations',completion:'open'}:{})};
 return {...previous,high:Math.max(previous.high,tick.mid),low:Math.min(previous.low,tick.mid),close:tick.mid,volume:previous.volume+1,isOpen:true,partial:true,...(tick.provider?{priceBasis:previous.priceBasis==='provider-ohlc'?'unknown':'midpoint-derived',volumeType:'local-observation',tickVolume:null,actualVolume:null,aggregationProvenance:previous.priceBasis==='provider-ohlc'?'provider-bar-with-local-midpoint-updates':'local-midpoint-observations',completion:'open'}:{})};
}


function retryDelayMs(header,status,now){
 const fallback=status===429?60000:10000;
 if(header==null||String(header).trim()==='')return fallback;
 const raw=String(header).trim();
 const delay=/^\d+(?:\.\d+)?$/.test(raw)?Number(raw)*1000:Date.parse(raw)-now;
 return Number.isFinite(delay)?Math.max(1000,delay):fallback;
}
function restError(status,retryAt,message){
 const e=new Error(message||'Biquote request failed: '+status);e.status=status;e.retryAt=retryAt;return e;
}
function createBiquoteRest({fetcher=fetch,clock=Date.now}={}){
 const base='https://biquote.io';
 let blockedUntil=0,blockedStatus=0;
 async function json(path,signal){
  if(signal?.aborted)throw new Error('Cancelled');
  if(clock()<blockedUntil)throw restError(blockedStatus,blockedUntil,'Provider REST cooldown');
  const deadline=AbortSignal.timeout(10000);
  const res=await fetcher(base+path,{signal:signal?AbortSignal.any([signal,deadline]):deadline,credentials:'omit',cache:'no-store',redirect:'error'});
  if(signal?.aborted)throw new Error('Cancelled');
  if(!res.ok){
   if(res.status===429||res.status===503){blockedStatus=res.status;blockedUntil=Math.max(blockedUntil,clock()+retryDelayMs(res.headers?.get('Retry-After'),res.status,clock()));throw restError(res.status,blockedUntil);}
   throw restError(res.status,0);
  }
  const data=await res.json();if(signal?.aborted)throw new Error('Cancelled');return data;
 }
 async function latest(symbol,signal,{allowStale=false}={}){symbolName(symbol);const tick=normalizeTick(await json('/api/'+encodeURIComponent(symbol)+(allowStale?'?allowStale=true':''),signal),symbol);if(!tick)throw new Error('Invalid latest tick');return tick;}
 async function active(signal){
  const rows=await json('/api/active',signal);
  if(!Array.isArray(rows))throw new Error('Invalid symbol catalogue');
  return rows.filter(x=>typeof x.name==='string'&&/^[A-Z0-9._-]{1,32}$/.test(x.name)).map(x=>({symbol:x.name,description:String(x.description||x.name),type:String(x.type||'')}));
 }
 async function candles(symbol,resolution,count=500,signal){
  symbolName(symbol);const interval=timeframe(resolution);
  if(!Number.isInteger(count)||count<1||count>1000)throw new Error('Invalid candle count');
  const data=await json('/api/'+encodeURIComponent(symbol)+'/ohlc?'+new URLSearchParams({interval,limit:String(Math.min(count,historyCaps[interval]))}),signal);
  if(data.symbol!==symbol||data.interval!==interval||!Array.isArray(data.bars))throw new Error('Unexpected history response');
  return normalizeHistory(data.bars,interval,Date.now());
 }
 return {active,candles,latest,restBlockedUntil:()=>blockedUntil};
}

// Common bounded transport. Connection ownership and retry scheduling remain with the caller.
function createBiquoteStream({signalR,clock=Date.now,automaticReconnect=false}={}){
 return async function subscribe(symbol,{resolution,onTick,onCandle=()=>{},onStatus=()=>{},onResync=()=>{},signal}){
  symbolName(symbol);if(!signalR)throw Error('SignalR client unavailable');
  const interval=resolution==null?null:timeframe(resolution);
  let builder=new signalR.HubConnectionBuilder().withUrl('https://biquote.io/hubs/tick',{withCredentials:false,timeout:8000});
  if(automaticReconnect)builder=builder.withAutomaticReconnect([0,2000,10000,30000]);
  const connection=builder.build();connection.serverTimeoutInMilliseconds=30000;
  let closed=false,last=-Infinity,timer,stopPromise,rejectAbort;
  function stop(){
   if(stopPromise)return stopPromise;
   closed=true;clearTimeout(timer);signal?.removeEventListener('abort',abort);
   stopPromise=Promise.resolve().then(()=>connection.stop()).catch(()=>{});return stopPromise;
  }
  function abort(){rejectAbort?.(Error('Cancelled'));void stop();}
  function subscribeCandles(){
   if(interval)void connection.invoke('SubscribeCandles',[symbol],interval).catch(()=>{if(!closed)onStatus('candle-unavailable');});
  }
  connection.on('ReceiveTick',raw=>{if(closed)return;const tick=normalizeTick(raw,symbol);if(!tick||tick.time<last)return;last=tick.time;onTick(tick);});
  connection.on('ReceiveCandle',raw=>{
   if(closed||!interval||raw?.symbol!==symbol||raw.interval!==interval)return;
   try{const c=bar(raw,interval);if(c.closeTime>clock()+10000)return;onCandle({...c,isOpen:false,providerClosed:true});}catch{/* Malformed provider events are ignored. */}
  });
  if(automaticReconnect){
   connection.onreconnecting(()=>{if(!closed)onStatus('reconnecting');});
   connection.onreconnected(async()=>{
    if(closed)return;
    try{await connection.invoke('Subscribe',[symbol]);if(closed)return;subscribeCandles();await onResync();if(!closed)onStatus('connected');}
    catch{if(!closed)onStatus('error');}
   });
  }
  connection.onclose(()=>{if(!closed)onStatus('disconnected');});
  try{
   if(signal?.aborted)throw Error('Cancelled');
   const cancelled=new Promise((_,reject)=>{rejectAbort=reject;});
   signal?.addEventListener('abort',abort,{once:true});
   const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Streaming timeout')),9000);});
   const startup=(async()=>{await connection.start();if(closed)throw Error('Cancelled');await connection.invoke('Subscribe',[symbol]);})();
   await Promise.race([startup,deadline,cancelled]);
   clearTimeout(timer);rejectAbort=null;if(closed)throw Error('Cancelled');onStatus('connected');subscribeCandles();
  }catch(e){rejectAbort=null;await stop();throw e;}
  return stop;
 };
}

Object.defineProperty(globalThis,'PSPBiquoteCore',{value:Object.freeze({intervals,durations,historyCaps,symbolName,timeframe,bar,parseProviderTime,normalizeTick,isFreshQuote,normalizeHistory,applyTick,retryDelayMs,createBiquoteRest,createBiquoteStream}),configurable:false,writable:false});
})();

/* Common market-data protocol and adapter lifecycle. No private keys, new provider endpoints or activation switches. */
(()=>{'use strict';
const TF=Object.freeze({'1':'M1','5':'M5','15':'M15','30':'M30','60':'H1','240':'H4','D':'D1','W':'W1','M':'MN1'});
const WIDTH=Object.freeze({M1:60000,M5:300000,M15:900000,M30:1800000,H1:3600000,H4:14400000,D1:86400000});
const STATES=Object.freeze(['disabled','disconnected','connecting','connected','reconnecting','degraded','rate-limited','authentication-required','unavailable','disposed']);
const transitions=Object.freeze({disabled:['disposed'],disconnected:['connecting','degraded','rate-limited','authentication-required','unavailable','disposed'],connecting:['connected','disconnected','degraded','rate-limited','authentication-required','unavailable','disposed'],connected:['reconnecting','disconnected','degraded','rate-limited','authentication-required','unavailable','disposed'],reconnecting:['connected','disconnected','degraded','rate-limited','authentication-required','unavailable','disposed'],degraded:['connecting','connected','reconnecting','disconnected','rate-limited','authentication-required','unavailable','disposed'],'rate-limited':['connecting','connected','reconnecting','disconnected','degraded','authentication-required','unavailable','disposed'],'authentication-required':['disconnected','disposed'],unavailable:['connecting','disconnected','degraded','rate-limited','authentication-required','disposed'],disposed:[]});
const capabilities=Object.freeze(['stream','quote','history','catalogue','marketStatus','bidAsk','tradedPrice','tickVolume','actualVolume','timestamp','sequence','subscriptions','pagination']);
const own=(o,k)=>Object.hasOwn(o,k);
function fail(code,message){const e=Error(message||code);e.code=code;return e;}
function checkState(from,to){if(!STATES.includes(from)||!STATES.includes(to)||from!==to&&!transitions[from].includes(to))throw fail('INVALID_STATE','Invalid lifecycle transition '+from+' -> '+to);return to;}
function timestamp(value,unit='iso'){
 let n;
 if(unit==='iso'){
  if(typeof value!=='string'||! /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i.test(value))throw fail('INVALID_TIME','Timestamp requires explicit timezone');
  const day=value.slice(0,10),cal=Date.parse(day+'T00:00:00Z');
  if(!Number.isFinite(cal)||new Date(cal).toISOString().slice(0,10)!==day)throw fail('INVALID_TIME','Invalid calendar date');
  n=Date.parse(value);
 }else if(unit==='seconds'||unit==='milliseconds'){
  if(typeof value!=='number'||!Number.isFinite(value))throw fail('INVALID_TIME','Explicit numeric timestamp required');
  n=unit==='seconds'?value*1000:value;
 }else throw fail('INVALID_TIME','Unknown timestamp unit');
 if(!Number.isSafeInteger(n)||n<0||n>8640000000000000)throw fail('INVALID_TIME','Invalid UTC timestamp');
 return n;
}
function identity(context){
 if(!context||typeof context.provider!=='string'||! /^[a-z][a-z0-9-]{1,63}$/.test(context.provider)||typeof context.instrument!=='string'||! /^[A-Z0-9:._/-]{1,100}$/.test(context.instrument)||typeof context.providerSymbol!=='string'||! /^[A-Z0-9:._/-]{1,80}$/.test(context.providerSymbol))throw fail('INVALID_IDENTITY');
 return {provider:context.provider,instrument:context.instrument,providerSymbol:context.providerSymbol,assetClass:context.assetClass??null};
}
function numeric(v,{positive=false,allowNegative=false}={}){if(v==null)return null;if(typeof v!=='number'||!Number.isFinite(v)||positive&&!allowNegative&&v<=0)throw fail('INVALID_PRICE');return v;}
function normalizeEvent(raw,context,{receivedAt=Date.now(),futureToleranceMs=10000}={}){
 const id=identity(context);
 if(!raw||raw.symbol!==id.providerSymbol||!Number.isSafeInteger(receivedAt)||receivedAt<0||!Number.isSafeInteger(futureToleranceMs)||futureToleranceMs<0||futureToleranceMs>60000)throw fail('INVALID_EVENT');
 const t=timestamp(raw.originalTimestamp,raw.timestampUnit??'iso');
 if(t>receivedAt+futureToleranceMs)throw fail('FUTURE_EVENT');
 const opts={positive:true,allowNegative:context.allowNegative===true};
 const bid=numeric(raw.bid,opts),ask=numeric(raw.ask,opts),last=numeric(raw.lastTraded,opts),reportedLast=numeric(raw.reportedLast,opts);
 if(bid!==null&&ask!==null&&bid>ask)throw fail('CROSSED_QUOTE');
 if([bid,ask,last,reportedLast].every(x=>x===null))throw fail('MISSING_PRICE');
 const mid=bid!==null&&ask!==null?bid+(ask-bid)/2:null;
 if(mid!==null&&!Number.isFinite(mid))throw fail('INVALID_PRICE');
 const state=raw.marketState??null;
 if(state!==null&&!['open','closed','halted','preopen','postclose','unknown','tradeable','non-tradeable'].includes(state))throw fail('INVALID_MARKET_STATE');
 const seq=raw.sequence??null;
 if(seq!==null&&!(Number.isSafeInteger(seq)&&seq>=0)&&!(typeof seq==='string'&&/^[A-Za-z0-9._:-]{1,80}$/.test(seq)))throw fail('INVALID_SEQUENCE');
 const precision=raw.precision??null,minimumTick=numeric(raw.minimumTick,{positive:true});
 if(precision!==null&&(!Number.isInteger(precision)||precision<0||precision>18))throw fail('INVALID_PRECISION');
 return {...id,assetClass:id.assetClass??(typeof raw.assetType==='string'?raw.assetType:null),symbol:id.providerSymbol,time:t,originalTimestamp:raw.originalTimestamp,providerTimestamp:raw.providerTimestamp??null,receivedAt,sequence:seq,marketState:state,bid,ask,mid,lastTraded:last,reportedLast,precision,minimumTick,priceBasis:mid!==null?'midpoint-derived':last!==null?'last-traded':'indicative',priceProvenance:raw.priceProvenance??'provider-quote',timestampProvenance:raw.timestampProvenance??'provider-timestamp',source:raw.source??null,stale:raw.stale===true,quoteAgeSeconds:raw.quoteAgeSeconds??null,qualityFlags:[...(raw.stale===true?['stale']:[]),...(state===null?['market-state-unknown']:[])]};
}
function candle(raw,context,{now=Date.now(),alignment='utc',futureToleranceMs=10000}={}){
 const id=identity(context),tf=TF[context.resolution]??context.resolution;
 if(!Object.values(TF).includes(tf)||!raw||raw.symbol!=null&&raw.symbol!==id.providerSymbol||raw.provider!=null&&raw.provider!==id.provider||raw.instrument!=null&&raw.instrument!==id.instrument)throw fail('INVALID_CANDLE_IDENTITY');
 const start=timestamp(raw.openTime,'milliseconds'),end=timestamp(raw.closeTime,'milliseconds'),width=WIDTH[tf];
 if(end<start||start>now+futureToleranceMs||alignment==='utc'&&(!width||start%width!==0||end!==start+width-1))throw fail('INVALID_CANDLE_TIME');
 const opts={positive:true,allowNegative:context.allowNegative===true},[open,high,low,close]=[raw.open,raw.high,raw.low,raw.close].map(v=>numeric(v,opts));
 if([open,high,low,close].some(v=>v===null)||low>Math.min(open,close)||high<Math.max(open,close)||low>high)throw fail('INVALID_OHLC');
 const tickVolume=raw.tickVolume??null,actualVolume=raw.actualVolume??null,volume=raw.volume??null;
 for(const v of [tickVolume,actualVolume,volume])if(v!==null&&(!Number.isFinite(v)||v<0))throw fail('INVALID_VOLUME');
 if(typeof raw.isOpen!=='boolean')throw fail('INVALID_COMPLETION');
 const volumeType=raw.volumeType??(tickVolume!==null?'tick':actualVolume!==null?'actual':'unknown');
 if(!['tick','actual','unknown','local-observation'].includes(volumeType)||volumeType==='tick'&&tickVolume===null||volumeType==='actual'&&actualVolume===null)throw fail('INVALID_VOLUME_TYPE');
 const priceBasis=context.priceBasis??raw.priceBasis??'unknown';
 if(raw.priceBasis!=null&&context.priceBasis!=null&&raw.priceBasis!==context.priceBasis)throw fail('PRICE_BASIS_MISMATCH');
 if(!['unknown','provider-ohlc','midpoint-derived','midpoint','bid','ask','last-traded','indicative'].includes(priceBasis))throw fail('INVALID_PRICE_BASIS');
 return {...id,symbol:id.providerSymbol,resolution:context.resolution,timeframe:tf,openTime:start,closeTime:end,open,high,low,close,volume:volume??tickVolume??actualVolume,volumeType,tickVolume,actualVolume,isOpen:raw.isOpen,completion:raw.isOpen?'open':'closed',priceBasis,source:raw.source??null,sourceProvenance:context.sourceProvenance??'provider-history',aggregationProvenance:raw.aggregationProvenance??null,qualityFlags:raw.partial?['partial']:[],originalOpenTime:raw.originalOpenTime??null, ...(raw.providerClosed?{providerClosed:true}:{}),...(raw.partial?{partial:true}:{})};
}
function history(rows,context,opts={}){
 if(!Array.isArray(rows)||!rows.length||rows.length>5000)throw fail('INVALID_HISTORY');
 const map=new Map();
 for(const raw of rows){const c=candle(raw,context,opts),old=map.get(c.openTime);if(!old||old.isOpen&&!c.isOpen||old.isOpen===c.isOpen)map.set(c.openTime,c);}
 const sorted=[...map.values()].sort((a,b)=>a.openTime-b.openTime);
 const gaps=[];for(let i=1;i<sorted.length;i++){if(sorted[i].openTime<=sorted[i-1].closeTime)throw fail('OVERLAPPING_HISTORY');if(sorted[i].openTime>sorted[i-1].closeTime+1)gaps.push({after:sorted[i-1].closeTime,before:sorted[i].openTime,status:'unclassified-session-gap'});}
 return {rows:sorted,gaps,partial:sorted.some(x=>x.isOpen)};
}
function storageKey(row){const id=identity(row);if(!Object.values(TF).includes(row.timeframe)||typeof row.priceBasis!=='string')throw fail('INVALID_STORAGE_KEY');return JSON.stringify([id.provider,id.instrument,row.timeframe,row.priceBasis]);}
// Exact sequence when supplied; otherwise timestamp plus complete quote fingerprint. Bounded per subscription.
function createEventWindow({limit=2048}={}){
 if(!Number.isInteger(limit)||limit<1||limit>8192)throw fail('INVALID_WINDOW');
 const seen=new Map();let latest=-Infinity,scope=null,sequence=-1;
 return Object.freeze({accept(event){const key=JSON.stringify([event.provider,event.instrument]);if(scope!==null&&scope!==key)return 'wrong-context';scope=key;
 if(event.time<latest||typeof event.sequence==='number'&&event.sequence<sequence)return 'out-of-order';
 const fingerprint=event.sequence!==null?JSON.stringify(['sequence',event.sequence]):JSON.stringify([event.time,event.bid,event.ask,event.lastTraded,event.reportedLast,event.marketState,event.stale]);
 if(seen.has(fingerprint))return 'duplicate';
 seen.set(fingerprint,true);if(seen.size>limit)seen.delete(seen.keys().next().value);
 latest=Math.max(latest,event.time);if(typeof event.sequence==='number')sequence=Math.max(sequence,event.sequence);return 'accepted';},size:()=>seen.size,clear(){seen.clear();latest=-Infinity;scope=null;sequence=-1;}});
}
function classify(error){if(error?.status===401||error?.status===403)return 'authentication-required';if(error?.status===429||error?.status===503)return 'rate-limited';if(error?.name==='AbortError'||error?.code==='CANCELLED'||/Cancelled|aborted/i.test(error?.message??''))return 'cancelled';if(error?.name==='TimeoutError'||/timeout/i.test(error?.message??''))return 'timeout';return 'unavailable';}
function validateAdapter(a){
 if(!a||typeof a.id!=='string'||!a.capabilities||!capabilities.every(k=>typeof a.capabilities[k]==='boolean')||!['connect','disconnect','subscribe','unsubscribe','latest','candles','active','marketStatus','health','connectionState','reconnect','dispose','restBlockedUntil'].every(k=>typeof a[k]==='function'))throw fail('INVALID_ADAPTER');return a;
}
// Underlying driver has the accepted read-only operations; no socket opens until subscription.
function createAdapter({id,caps,driver,contextFor,clock=Date.now,maxRequests=8,maxSubscriptions=1,requestTimeoutMs=12000}){
 if(!driver||typeof contextFor!=='function'||typeof id!=='string'||!capabilities.every(k=>typeof caps?.[k]==='boolean')||!Number.isInteger(maxRequests)||maxRequests<1||maxRequests>32||!Number.isInteger(maxSubscriptions)||maxSubscriptions<1||maxSubscriptions>8||!Number.isInteger(requestTimeoutMs)||requestTimeoutMs<1||requestTimeoutMs>30000)throw fail('INVALID_ADAPTER');
 for(const [cap,method] of [['quote','latest'],['history','candles'],['catalogue','active'],['stream','subscribe']])if(caps[cap]&&typeof driver[method]!=='function')throw fail('INVALID_ADAPTER');
 let state='disconnected',disposed=false,epoch=0,scopeAbort=new AbortController(),inflight=0,received=0,lastError=null,dropped=0;const subscriptions=new Map();let serial=Promise.resolve();
 function set(next){if(state!==next)state=checkState(state,next);}
 function alive(){if(disposed)throw fail('DISPOSED');}
 function support(cap){alive();if(!caps[cap])throw fail('UNSUPPORTED_CAPABILITY','Unsupported capability: '+cap);}
 function context(symbol,resolution){const ctx=contextFor(symbol,resolution);if(!ctx||ctx.provider!==id||ctx.providerSymbol!==symbol&&ctx.instrument!==symbol)throw fail('INVALID_IDENTITY');identity(ctx);return ctx;}
 function report(e){const code=classify(e);if(code==='cancelled'||disposed)return;lastError=code;if(state==='authentication-required')return;set(code==='timeout'?'degraded':code);}
 async function request(cap,signal,fn){
  support(cap);if(state==='authentication-required')throw fail('AUTHENTICATION_REQUIRED');
  if(signal?.aborted)throw fail('CANCELLED','Cancelled');if(inflight>=maxRequests)throw fail('REQUEST_BUDGET');
  const generation=epoch,deadline=AbortSignal.timeout(requestTimeoutMs),abort=AbortSignal.any([scopeAbort.signal,deadline,...(signal?[signal]:[])]);inflight++;
  let cancel,work;
  try{
   const cancelled=new Promise((_,reject)=>{cancel=()=>reject(deadline.aborted&&!scopeAbort.signal.aborted&&!signal?.aborted?fail('TIMEOUT','Request timeout'):fail('CANCELLED','Cancelled'));abort.addEventListener('abort',cancel,{once:true});if(abort.aborted)cancel();});
   work=Promise.resolve().then(()=>{if(abort.aborted)throw fail('CANCELLED','Cancelled');return fn(abort);});
   const result=await Promise.race([work,cancelled]);
   if(disposed||epoch!==generation||abort.aborted)throw fail('CANCELLED','Cancelled');return result;
  }catch(e){if(epoch===generation)report(e);throw e;}finally{abort.removeEventListener('abort',cancel);if(work)void work.then(()=>inflight--,()=>inflight--);else inflight--;}
 }
 async function latest(symbol,signal,options){const ctx=context(symbol);return request('quote',signal,async s=>{const raw=await driver.latest(symbol,s,options);const value=normalizeEvent(raw,ctx,{receivedAt:clock()});received=value.receivedAt;return value;});}
 async function candles(symbol,resolution,count,signal){const ctx=context(symbol,resolution);if(!TF[resolution]||!ctx.resolution)throw fail('UNSUPPORTED_CAPABILITY','Unsupported timeframe');return request('history',signal,async s=>history(await driver.candles(symbol,resolution,count,s),ctx,{now:clock()}).rows);}
 async function active(signal){return request('catalogue',signal,async s=>(await driver.active(s)).map(row=>({...row,...context(row.symbol)})));}
 async function marketStatus(symbol,signal){support('marketStatus');return (await latest(symbol,signal)).marketState;}
 function connect(){alive();if(state==='authentication-required')return Promise.reject(fail('AUTHENTICATION_REQUIRED'));if(state==='disconnected'||state==='unavailable'||state==='degraded'||state==='rate-limited')set('connecting');return Promise.resolve();}
 async function stopRecord(rec){if(rec.stopPromise)return rec.stopPromise;rec.abort.abort();rec.window.clear();rec.stopPromise=Promise.resolve(rec.start).catch(()=>{}).then(()=>rec.stop?.()).catch(()=>{}).finally(()=>{subscriptions.delete(rec.key);if(rec.external)rec.external.removeEventListener('abort',rec.externalAbort);if(!disposed&&!subscriptions.size&&state!=='authentication-required'&&state!=='rate-limited'&&state!=='unavailable')set('disconnected');});return rec.stopPromise;}
 async function subscribe(symbol,{resolution,onTick=()=>{},onCandle=()=>{},onStatus=()=>{},onResync=()=>{},signal}={}){
  support('stream');const ctx=context(symbol,resolution);if(signal?.aborted)throw fail('CANCELLED','Cancelled');
  if(state==='authentication-required')throw fail('AUTHENTICATION_REQUIRED');
  // Wait for prior cancellation cleanup before reusing the connection slot.
  const closing=[...subscriptions.values()].filter(x=>x.stopPromise);if(closing.length)await Promise.all(closing.map(x=>x.stopPromise));
  alive();if(signal?.aborted)throw fail('CANCELLED','Cancelled');
  if(subscriptions.size>=maxSubscriptions)throw fail('SUBSCRIPTION_LIMIT');
  void connect();alive();if(signal?.aborted)throw fail('CANCELLED','Cancelled');if(subscriptions.size>=maxSubscriptions)throw fail('SUBSCRIPTION_LIMIT');
  const generation=epoch,key=Symbol(),rec={key,abort:new AbortController(),window:createEventWindow(),external:signal,stop:null,start:null,stopPromise:null};subscriptions.set(key,rec);
  const valid=()=>!disposed&&generation===epoch&&!rec.abort.signal.aborted&&subscriptions.get(key)===rec;
  const stop=()=>stopRecord(rec);rec.externalAbort=()=>{void stop();};signal?.addEventListener('abort',rec.externalAbort,{once:true});
  if(signal?.aborted){await stop();throw fail('CANCELLED','Cancelled');}
  const deliverStatus=v=>{if(!valid())return;const next={connected:'connected',reconnecting:'reconnecting',disconnected:'disconnected',error:'degraded','candle-unavailable':'degraded'}[v];if(next&&state!=='authentication-required'){if(next==='connected'&&['disconnected','unavailable'].includes(state))set('connecting');set(next);}onStatus(v);};
  rec.start=(async()=>{
   const off=await driver.subscribe(symbol,{resolution,signal:rec.abort.signal,onTick:raw=>{if(!valid())return;try{const tick=normalizeEvent(raw,ctx,{receivedAt:clock()});const result=rec.window.accept(tick);if(result!=='accepted'){dropped++;return;}received=tick.receivedAt;onTick(tick);}catch{dropped++;}},onCandle:raw=>{if(!valid())return;try{const c=candle(raw,ctx,{now:clock()});onCandle(c);}catch{dropped++;}},onStatus:deliverStatus,onResync:async()=>{if(valid())await onResync();}});
   if(typeof off!=='function')throw fail('INVALID_ADAPTER');rec.stop=off;
  })();
  try{await rec.start;if(!valid())throw fail('CANCELLED','Cancelled');if(state==='connecting'||state==='degraded'||state==='rate-limited')set('connected');return stop;}
  catch(e){if(valid())report(e);await stop();throw e;}
 }
 function disconnect(){const task=async()=>{epoch++;scopeAbort.abort();scopeAbort=new AbortController();await Promise.all([...subscriptions.values()].map(stopRecord));if(!disposed)set('disconnected');};serial=serial.then(task,task);return serial;}
 async function reconnect(){await disconnect();await connect();} // Consumer resubscribes explicitly, no hidden duplicate connection.
 async function dispose(){if(disposed)return serial;disposed=true;set('disposed');return disconnect();}
 return Object.freeze(validateAdapter({id,capabilities:Object.freeze({...caps}),connect,disconnect,subscribe,unsubscribe:stop=>{if(typeof stop!=='function')throw fail('INVALID_SUBSCRIPTION');return stop();},latest,candles,active,marketStatus,health:()=>Object.freeze({state,receivedAt:received||null,lastError,dropped,inflight,subscriptions:subscriptions.size,retryAt:driver.restBlockedUntil?.()??0}),connectionState:()=>state,reconnect,dispose,restBlockedUntil:()=>driver.restBlockedUntil?.()??0}));
}
const biquoteCapabilities=Object.freeze({stream:true,quote:true,history:true,catalogue:true,marketStatus:true,bidAsk:true,tradedPrice:false,tickVolume:true,actualVolume:false,timestamp:true,sequence:false,subscriptions:true,pagination:false});
// Legacy Biquote display adapter only; not a grant for storage, redistribution or customer Pine execution.
function createExistingBiquoteAdapter({fetcher=fetch,signalR,clock=Date.now,automaticReconnect=false}={}){
 const core=globalThis.PSPBiquoteCore,rest=core.createBiquoteRest({fetcher,clock}),subscribe=core.createBiquoteStream({signalR,clock,automaticReconnect});
 const knownTypes=new Map();
 const contextFor=(symbol,resolution)=>{core.symbolName(symbol);if(resolution!=null)core.timeframe(resolution);return {provider:'biquote',providerSymbol:symbol,instrument:'BIQUOTE:'+symbol,assetClass:knownTypes.get(symbol)??null,resolution,priceBasis:'provider-ohlc',sourceProvenance:'biquote-provider'};};
 return createAdapter({id:'biquote',caps:biquoteCapabilities,clock,contextFor,driver:{...rest,subscribe,async active(signal){const rows=await rest.active(signal);knownTypes.clear();for(const row of rows.slice(0,4096))if(row.type)knownTypes.set(row.symbol,row.type);return rows;}}});
}
Object.defineProperty(globalThis,'PSPMarketData',{value:Object.freeze({TF,WIDTH,STATES,capabilities,checkState,timestamp,normalizeEvent,candle,history,storageKey,createEventWindow,classify,validateAdapter,createAdapter,createExistingBiquoteAdapter,biquoteCapabilities}),configurable:false,writable:false});
})();
