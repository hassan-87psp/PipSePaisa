// Biquote public read-only feed. Never send user identity or indicator code to this service.
export const intervals=Object.freeze({'1':'1m','5':'5m','15':'15m','30':'30m','60':'1h','240':'4h','D':'1d'});
const durations={'1m':60000,'5m':300000,'15m':900000,'30m':1800000,'1h':3600000,'4h':14400000,'1d':86400000};
const base='https://biquote.io';
function symbolName(symbol){if(typeof symbol!=='string'||! /^[A-Z0-9._-]{1,32}$/.test(symbol))throw new Error('Invalid symbol');return symbol;}
function timeframe(resolution){if(!Object.hasOwn(intervals,resolution))throw new Error('Unsupported timeframe');return intervals[resolution];}
function bar(row,interval){
 const openTime=Date.parse(row.openTime),{open,high,low,close}=row;
 const volume=row.tickVolume;
 if(!Number.isSafeInteger(openTime)||![open,high,low,close,volume].every(Number.isFinite)||low<=0||low>Math.min(open,close)||high<Math.max(open,close)||volume<0)throw new Error('Invalid provider candle');
 return {openTime,closeTime:openTime+durations[interval]-1,open,high,low,close,volume,isOpen:row.isOpen===true};
}
export function normalizeTick(row,symbol){
 if(!row||row.symbol!==symbol)return null;
 const {bid,ask}=row,time=Date.parse(row.time);
 if(![bid,ask,time].every(Number.isFinite)||bid<=0||ask<bid)return null;
 return {symbol,time,bid,ask,mid:(bid+ask)/2};
}
export function createBiquoteFeed({fetcher=fetch,signalR}={}){
 async function json(path,signal){
  const res=await fetcher(base+path,{signal,credentials:'omit',cache:'no-store',redirect:'error'});
  if(!res.ok)throw new Error('Biquote request failed: '+res.status);
  return res.json();
 }
 async function active(signal){
  const rows=await json('/api/active',signal);
  if(!Array.isArray(rows))throw new Error('Invalid symbol catalogue');
  return rows.filter(x=>typeof x.name==='string'&&/^[A-Z0-9._-]{1,32}$/.test(x.name)).map(x=>({symbol:x.name,description:String(x.description||x.name),type:String(x.type||'')}));
 }
 async function candles(symbol,resolution,count=500,signal){
  symbolName(symbol);const interval=timeframe(resolution);
  if(!Number.isInteger(count)||count<1||count>1000)throw new Error('Invalid candle count');
  const data=await json('/api/'+encodeURIComponent(symbol)+'/ohlc?'+new URLSearchParams({interval,limit:String(count)}),signal);
  if(data.symbol!==symbol||data.interval!==interval||!Array.isArray(data.bars))throw new Error('Unexpected history response');
  const unique=new Map();for(const row of data.bars){const c=bar(row,interval);if(unique.has(c.openTime))throw new Error('Duplicate provider candle');unique.set(c.openTime,c);}
  return [...unique.values()].sort((a,b)=>a.openTime-b.openTime);
 }
 async function subscribe(symbol,{onTick,onStatus=()=>{},onResync=()=>{}}){
  symbolName(symbol);if(!signalR)throw new Error('SignalR client unavailable');
  const connection=new signalR.HubConnectionBuilder().withUrl(base+'/hubs/tick',{withCredentials:false}).withAutomaticReconnect([0,2000,10000,30000]).build();
  let closed=false,last=-Infinity;
  connection.on('ReceiveTick',raw=>{if(closed)return;const tick=normalizeTick(raw,symbol);if(!tick||tick.time<last)return;last=tick.time;onTick(tick);});
  connection.onreconnecting(()=>{if(!closed)onStatus('reconnecting');});
  connection.onreconnected(async()=>{if(closed)return;try{await connection.invoke('Subscribe',[symbol]);await onResync();if(!closed)onStatus('connected');}catch{if(!closed)onStatus('error');}});
  connection.onclose(()=>{if(!closed)onStatus('disconnected');});
  try{await connection.start();await connection.invoke('Subscribe',[symbol]);onStatus('connected');}
  catch(e){closed=true;await connection.stop().catch(()=>{});throw e;}
  return async()=>{if(closed)return;closed=true;await connection.stop();};
 }
 return {active,candles,subscribe};
}
// Mid-price candle aggregation, no synthetic bars across gaps.
export function applyTick(previous,tick,resolution){
 const interval=timeframe(resolution),width=durations[interval],openTime=Math.floor(tick.time/width)*width;
 if(previous&&openTime<previous.openTime)return previous;
 if(!previous||openTime>previous.openTime)return {openTime,closeTime:openTime+width-1,open:tick.mid,high:tick.mid,low:tick.mid,close:tick.mid,volume:1,isOpen:true};
 return {...previous,high:Math.max(previous.high,tick.mid),low:Math.min(previous.low,tick.mid),close:tick.mid,volume:previous.volume+1,isOpen:true};
}
