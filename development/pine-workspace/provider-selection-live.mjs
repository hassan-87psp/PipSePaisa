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

// Mixed actual/controlled acceptance, separate from public factory, no fixture source may enter the authorized router.
const {createProviderAdapter}=await import('./provider-adapter.mjs');
const {controlled}=await import('./parallel-fixtures.mjs');
const local=['fixture-a','fixture-b'],fixtures=new Map(local.map(id=>[id,controlled(id)])),mixedManager=globalThis.PSPParallelMarket.createManager({definitions:[{id:'biquote',resolve:s=>({instrument:'BIQUOTE:'+s,providerSymbol:s})},...local.map(id=>({id,resolve:s=>s==='FIXTURE'?{instrument:id.toUpperCase()+':'+s,providerSymbol:s}:null}))],authorize:(id,use,s)=>{if(id==='biquote'&&s!=='BTCUSD')throw Error('Unverified instrument');if(id!=='biquote'&&!fixtures.has(id))throw Error('Ineligible');},create:id=>id==='biquote'?createProviderAdapter(id,{signalR}):fixtures.get(id).adapter});
const contract={instrument:'BIQUOTE:BTCUSD',assetClass:'provider-specific',marketType:'provider-specific',contractType:'provider-specific',currency:'provider-specific',quoteBasis:'midpoint-derived',historyBasis:'provider-ohlc',precision:'provider-specific',session:'provider-specific'};
const mixedRouter=S.createRouter({manager:mixedManager,candidatesFor:()=>[{provider:'biquote',instrument:'BIQUOTE:BTCUSD',alias:'BTCUSD',contract},...local.map(id=>({provider:id,instrument:id.toUpperCase()+':FIXTURE',alias:'FIXTURE',contract}))],authorize:x=>x.provider==='biquote'});
try{
 let actual=0,transitions=0,fixtureEvents=0;const started=performance.now();
 const off=await mixedRouter.subscribe('BTCUSD',{resolution:'1',onTick:q=>{assert.equal(q.provider,'biquote');actual++;},onTransition:()=>{transitions++;return false;}});
 await mixedManager.startMany(local.map(id=>({id,symbol:'FIXTURE',options:{onTick:()=>fixtureEvents++}})));assert.equal(mixedManager.health().connections,3);
 for(let i=1;i<=10;i++){fixtures.get(local[0]).emit(i,i===4?{bid:NaN}:{});fixtures.get(local[1]).emit(i);if(i===5)fixtures.get(local[0]).status('reconnecting');if(i===6)fixtures.get(local[0]).status('connected');await new Promise(r=>setTimeout(r,1000));}
 const d=mixedRouter.selection('BTCUSD');assert.equal(d.selected,'biquote');assert.ok(d.scores.filter(x=>!x.eligible).length===2);assert.equal(transitions,0);assert.ok(actual>=2&&fixtureEvents>=10);const o=mixedRouter.observations();assert.ok(o.find(x=>x.provider==='fixture-a').counts.invalid>=1);await off();await mixedRouter.dispose();assert.equal(mixedManager.health().connections,0);assert.equal(mixedRouter.observations().length,0);console.log('ROUTER MIXED ACCEPTANCE '+JSON.stringify({actualProviders:1,controlledProviders:2,actualTicks:actual,fixtureEvents,durationMs:performance.now()-started,selected:d.selected,fixtureTransitions:transitions,cleanup:0}));
}finally{await mixedRouter.dispose();}
