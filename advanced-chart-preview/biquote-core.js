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
 return {openTime,closeTime:openTime+durations[interval]-1,open,high,low,close,volume,isOpen:row.isOpen===true};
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
 return {symbol,time,bid,ask,mid:(bid+ask)/2,stale:row.stale===true,marketState,quoteAgeSeconds};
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
 if(previous&&(openTime<previous.openTime||(openTime===previous.openTime&&!previous.isOpen)))return previous;
 if(!previous||openTime>previous.openTime)return {openTime,closeTime:openTime+width-1,open:tick.mid,high:tick.mid,low:tick.mid,close:tick.mid,volume:1,isOpen:true,partial:true};
 return {...previous,high:Math.max(previous.high,tick.mid),low:Math.min(previous.low,tick.mid),close:tick.mid,volume:previous.volume+1,isOpen:true,partial:true};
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
  if(!res.ok){
   if(res.status===429||res.status===503){blockedStatus=res.status;blockedUntil=Math.max(blockedUntil,clock()+retryDelayMs(res.headers?.get('Retry-After'),res.status,clock()));throw restError(res.status,blockedUntil);}
   throw restError(res.status,0);
  }
  return res.json();
 }
 async function latest(symbol,signal){symbolName(symbol);const tick=normalizeTick(await json('/api/'+encodeURIComponent(symbol),signal),symbol);if(!tick)throw new Error('Invalid latest tick');return tick;}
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
