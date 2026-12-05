/* Shared pure Biquote protocol. Classic script for opaque-origin sandbox; side-effect import for internal ESM. No I/O, credentials or user state. */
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


Object.defineProperty(globalThis,'PSPBiquoteCore',{value:Object.freeze({intervals,durations,historyCaps,symbolName,timeframe,bar,parseProviderTime,normalizeTick,isFreshQuote,normalizeHistory,applyTick}),configurable:false,writable:false});
})();
