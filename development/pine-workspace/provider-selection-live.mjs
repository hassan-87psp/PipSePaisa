// Actual existing read-only Biquote routing; no synthetic prices or provider rankings.
import assert from 'node:assert/strict';import * as signalR from '@microsoft/signalr';
import './provider-adapter.mjs';
const S=globalThis.PSPProviderSelection,router=S.createExistingBiquoteRouter({signalR,automaticReconnect:true});
try{
 const rows=[];
 for(const symbol of ['XAUUSD','EURUSD','GBPUSD','USDJPY','BTCUSD','ETHUSD']){
  const q=await router.latest(symbol,AbortSignal.timeout(15000),{allowStale:true}),bars=await router.candles(symbol,'1',5,AbortSignal.timeout(15000));assert.equal(q.provider,'biquote');assert.equal(q.instrument,'BIQUOTE:'+symbol);assert.ok(bars.length&&bars.every(b=>b.provider==='biquote'&&b.instrument===q.instrument));const o=router.observations().find(x=>x.instrument===q.instrument);assert.ok(o.history.available);assert.ok(o.requestResponse.count);assert.equal(router.selection(symbol).selected,'biquote');rows.push({symbol,state:q.marketState,bars:bars.length,clock:o.clockQuality,requestResponse:o.requestResponse,historyDuration:o.historyDuration,history:o.history});
 }
 console.log('ROUTER LIVE QUOTE HISTORY '+JSON.stringify(rows));
 for(const symbol of ['BTCUSD','ETHUSD']){
  if(rows.find(x=>x.symbol===symbol).state!=='open')continue;
  let ticks=0,distinct=0,last=null;const start=performance.now();const off=await router.subscribe(symbol,{resolution:'1',onTick:q=>{ticks++;if(last!==null&&q.mid!==last)distinct++;last=q.mid;}});
  await new Promise(r=>setTimeout(r,15000));const o=router.observations().find(x=>x.instrument==='BIQUOTE:'+symbol),d=router.selection(symbol);assert.ok(ticks>=2&&distinct>0);assert.equal(d.selected,'biquote');assert.equal(o.clockQuality.confidence,'unsynchronized');assert.equal(o.estimatedDelay.count,0);assert.ok(o.normalization.count&&o.queue.count&&o.delivery.count);assert.equal(o.completeness,null);console.log('ROUTER LIVE STREAM '+JSON.stringify({symbol,durationMs:performance.now()-start,ticks,distinct,observation:o,decision:d}));await off();
 }
}finally{await router.dispose();assert.equal(router.health().connections,0);assert.equal(router.observations().length,0);console.log('ROUTER CLEANUP PASS');}
