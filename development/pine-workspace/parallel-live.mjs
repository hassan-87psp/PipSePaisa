// Existing authorized read-only Biquote plus two independent local synthetic adapters; never deployed.
import assert from 'node:assert/strict';import * as signalR from '@microsoft/signalr';
import {createProviderAdapter} from './provider-adapter.mjs';
import {parallel,controlled} from './parallel-fixtures.mjs';
const local=['fixture-a','fixture-b'],fixtures=new Map(local.map(id=>[id,controlled(id)])),counts={};
const m=parallel.createManager({definitions:[{id:'biquote',maxConnections:1,requestsPerMinute:15000,resolve:s=>({instrument:'BIQUOTE:'+s,providerSymbol:s})},...local.map(id=>({id,resolve:s=>s==='FIXTURE'?{instrument:id.toUpperCase()+':'+s,providerSymbol:s}:null}))],authorize:(id,use,s)=>{if(id==='biquote'&&!['XAUUSD','EURUSD','GBPUSD','USDJPY','BTCUSD','ETHUSD',undefined,null].includes(s))throw Error('Unverified instrument');if(id!=='biquote'&&!local.includes(id))throw Error('Ineligible');},create:id=>id==='biquote'?createProviderAdapter(id,{signalR}):fixtures.get(id).adapter});
try{
 const v=m.view('biquote'),rows=[];
 for(const symbol of ['XAUUSD','EURUSD','GBPUSD','USDJPY','BTCUSD','ETHUSD']){const q=await v.latest(symbol,AbortSignal.timeout(15000),{allowStale:true}),bars=await v.candles(symbol,'1',5,AbortSignal.timeout(15000));assert.equal(q.provider,'biquote');assert.equal(q.instrument,'BIQUOTE:'+symbol);assert.ok(bars.length&&bars.every(c=>c.provider==='biquote'&&c.instrument===q.instrument));rows.push({symbol,state:q.marketState,bars:bars.length});}
 console.log('PARALLEL LIVE QUOTE HISTORY '+JSON.stringify(rows));
 const symbol=rows.find(x=>['BTCUSD','ETHUSD'].includes(x.symbol)&&x.state==='open')?.symbol;assert.ok(symbol);
 let first=null,distinct=false;const started=Date.now();
 const outcomes=await m.startMany([{id:'biquote',symbol,options:{onTick(q){counts.biquote=(counts.biquote??0)+1;if(first===null)first=q.mid;else if(q.mid!==first)distinct=true;}}},...local.map(id=>({id,symbol:'FIXTURE',options:{onTick:q=>{assert.equal(q.provider,id);counts[id]=(counts[id]??0)+1;}}}))]);assert.ok(outcomes.every(x=>x.status==='fulfilled'));assert.equal(m.health().connections,3);
 for(let i=1;i<=15;i++){fixtures.get(local[0]).emit(i);fixtures.get(local[1]).emit(i);if(i===4)fixtures.get(local[0]).status('reconnecting');if(i===5){fixtures.get(local[0]).emit(i,{bid:NaN});fixtures.get(local[0]).status('connected');}if(i===8)await outcomes[1].value();await new Promise(r=>setTimeout(r,1000));}
 assert.ok(counts.biquote>=2&&distinct);assert.ok(counts['fixture-b']>=15);const h=m.health();await m.dispose();console.log('PARALLEL MIXED LIVE '+JSON.stringify({actualProviders:1,fixtureProviders:2,peakConnections:h.peakConnections,observationMs:Date.now()-started,liveSymbol:symbol,counts,distinctMovement:distinct,providerMetrics:h.providers.map(x=>({id:x.id,events:x.events,rejected:x.rejected,adapterDropped:x.adapter.dropped,state:x.state})),cleanup:m.health().connections}));
}finally{await m.dispose();}
