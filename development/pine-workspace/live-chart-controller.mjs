// Internal integration controller. Price display is indicative; history may use mixed provider sources.
// Live candles are locally estimated from midpoint ticks, reconciled with provider history on reconnect.
import {applyTick,isFreshQuote} from './biquote-feed.mjs';
const {createIncrementalEngine,reconcileHistory}=globalThis.PSPBiquoteCore;
export function createLiveChartController({feed,chart,onStatus=()=>{},onQuote=()=>{},now=Date.now,staleMs=15000}){
 let session=null,disposed=false;const listeners=new Set();
 function notify(s,kind){if(!current(s))return;for(const fn of listeners){try{fn({kind,symbol:s.symbol,resolution:s.resolution});}catch{}}}
 function subscribeData(fn){if(disposed)throw Error('Controller closed');listeners.add(fn);return ()=>listeners.delete(fn);}
 function current(s){return !disposed&&session===s&&!s.abort.signal.aborted;}
 function status(s,state){if(current(s))onStatus({state,symbol:s.symbol,resolution:s.resolution});}
 async function close(s){
  if(!s)return;s.abort.abort();s.engine?.dispose();clearInterval(s.watch);
  if(s.stop)await s.stop().catch(()=>{});
 }
 function tick(s,q){
  if(!current(s)||q.symbol!==s.symbol||s.source&&q.provider&&q.provider!==s.source||!Number.isFinite(q.time)||!Number.isFinite(q.mid))return;
  if(q.time<s.lastTick||!isFreshQuote({...q,marketState:q.marketState??null,quoteAgeSeconds:q.quoteAgeSeconds??null},now(),staleMs))return;
  if(s.loading){if(s.pending.length>=5000){s.overflow=true;return;}s.pending.push(q);return;}
  s.lastTick=q.time;s.received=now();const next=s.engine.ingest(q);s.rows=s.engine.rows();
  if(next){chart.updateCandle(next);notify(s,'candle');}
  onQuote({symbol:s.symbol,mid:q.mid,bid:q.bid,ask:q.ask,providerTime:q.time,ageMs:now()-q.time});
  status(s,'live');
 }
 async function refresh(s){
  if(!current(s))return;
  s.loading=true;
  status(s,'syncing');
  const started=now(),epoch=s.sourceEpoch;
  try{
   const rows=await feed.candles(s.symbol,s.resolution,500,s.abort.signal);
   if(!current(s)||epoch!==s.sourceEpoch)return;
   if(!rows.length||s.overflow||s.source&&rows.some(r=>r.provider&&r.provider!==s.source))throw new Error('Incomplete history window');
   s.source=rows[0].provider??s.source;const merged=reconcileHistory(s.rows,rows,s.resolution,1000);s.rows=s.engine.replace(merged,{preserveOrder:s.rows.length>0});chart.setCandles(s.rows);
   const pending=s.pending.splice(0);
   s.pending=[];s.loading=false;
   status(s,'awaiting-tick');notify(s,'history');
   for(const q of pending)tick(s,q);
  }catch(e){if(!current(s)||epoch!==s.sourceEpoch)return;s.loading=false;s.pending=[];s.overflow=false;status(s,'history-error');throw e;}
 }
 function transition(s,t){
  if(!current(s)||t.instrument!==s.symbol||t.resolution!==s.resolution||!t.rows?.length||t.rows.some(r=>r.provider!==t.provider||r.instrument!==t.providerInstrument)||s.source&&s.source!==t.previous)return false;
  const rows=t.rows.slice(-1000);try{chart.setCandles(rows);}catch{return false;}
  s.sourceEpoch++;s.source=t.provider;s.rows=s.engine.replace(rows);s.pending=[];s.loading=false;s.overflow=false;s.lastTick=-Infinity;s.received=0;
  // Existing data subscribers invalidate obsolete indicator snapshots on source transition.
  try{notify(s,'source-transition');status(s,'awaiting-tick');}catch{}return true;
 }
 async function open(symbol,resolution){
  if(disposed)throw new Error('Controller closed');
  const historicalOnly=feed.historicalOnly?.(symbol,resolution)===true;const old=session;const s={symbol,resolution,engine:historicalOnly?null:createIncrementalEngine({symbol,resolution,limit:1000}),historicalOnly,source:null,sourceEpoch:0,abort:new AbortController(),rows:[],pending:[],loading:true,overflow:false,lastTick:-Infinity,received:0,stop:null,watch:null};
  session=s;await close(old);
  if(!current(s))return;
  chart.setCandles([]);status(s,'connecting');
  if(historicalOnly){try{const rows=await feed.candles(symbol,resolution,500,s.abort.signal);if(!current(s))return;if(!rows.length)throw Error('History unavailable');s.rows=rows;s.loading=false;chart.setCandles(rows);status(s,'snapshot');notify(s,'history');return;}catch(e){if(current(s))status(s,'history-error');throw e;}}
  try{
   let stop;
   try{
    stop=await feed.subscribe(symbol,{signal:s.abort.signal,resolution:s.resolution,historyCount:500,onTransition:t=>transition(s,t),onTick:q=>tick(s,q),onStatus:v=>{if(v==='reconnecting'||v==='disconnected'||v==='error'||v==='unavailable'){s.loading=true;s.pending=[];status(s,v);}},onResync:()=>refresh(s)});
   }catch{
    // A transport outage must not prevent loading valid REST history. Never label it live.
    if(!current(s))return;
    await refresh(s);
    status(s,'disconnected');
    return;
   }
   if(!current(s)){await stop();return;}s.stop=stop;
   await refresh(s);
   if(!current(s))return;
   s.watch=setInterval(()=>{if(!s.loading&&(!s.received||now()-s.received>staleMs))status(s,'stale-or-market-closed');},1000);
  }catch(e){if(current(s)){status(s,'error');await close(s);throw e;}}
 }
 async function older(count=500){const s=session;if(!s||!current(s)||!s.rows.length||typeof feed.older!=='function')throw Error('Older history unavailable');const epoch=s.sourceEpoch,first=s.rows[0].openTime;const result=await feed.older(s.symbol,s.resolution,first,count,s.abort.signal);if(!current(s)||epoch!==s.sourceEpoch)throw Error('History superseded');const rows=result.rows.filter(r=>r.openTime<first);if(!rows.length)return result;const merged=[...rows,...s.rows].slice(-1000);if(s.engine)s.rows=s.engine.replace(merged,{preserveOrder:true});else s.rows=merged;chart.setCandles(s.rows);notify(s,'history');return {...result,rows:rows.slice()};}
 function candles(){return session?.rows.map(c=>({...c}))||[];}
 async function dispose(){if(disposed)return;disposed=true;listeners.clear();const old=session;session=null;await close(old);}
 return {open,older,candles,subscribeData,dispose};
}
