// Biquote public read-only feed. Never send user identity or indicator code to this service.
import '../../advanced-chart-preview/biquote-core.js';
const {intervals,durations,historyCaps,symbolName,timeframe,bar,normalizeHistory,normalizeTick,applyTick,isFreshQuote}=globalThis.PSPBiquoteCore;
export {intervals,normalizeTick,applyTick,isFreshQuote};
const base='https://biquote.io';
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
  const data=await json('/api/'+encodeURIComponent(symbol)+'/ohlc?'+new URLSearchParams({interval,limit:String(Math.min(count,historyCaps[interval]))}),signal);
  if(data.symbol!==symbol||data.interval!==interval||!Array.isArray(data.bars))throw new Error('Unexpected history response');
  return normalizeHistory(data.bars,interval,Date.now());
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
