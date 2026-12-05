import test from 'node:test';import assert from 'node:assert/strict';
import {fixtureManager,fixtureIds,parallel,controlled} from './parallel-fixtures.mjs';
import {createParallelProviderManager} from './provider-adapter.mjs';
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const spec=id=>({id,symbol:'FIXTURE',options:{}});
test('three truly independent controlled adapters start concurrently; slow provider does not block healthy delivery',async()=>{
 const {manager:m,entries:e}=fixtureManager({'fixture-b':{delay:80}});let received=[];
 const p=m.startMany(fixtureIds.map(id=>({...spec(id),options:{onTick:q=>received.push(q.provider)}})));
 await pause(10);assert.equal(e.get('fixture-a').stats.active,1);assert.equal(e.get('fixture-b').stats.active,0);assert.equal(e.get('fixture-c').stats.active,1);
 e.get('fixture-a').emit(1);e.get('fixture-c').emit(1);assert.deepEqual(received,['fixture-a','fixture-c']);const result=await p;assert.ok(result.every(x=>x.status==='fulfilled'));assert.equal(m.health().connections,3);e.get('fixture-b').emit(1);assert.equal(received.at(-1),'fixture-b');await m.dispose();assert.equal(m.health().connections,0);assert.ok([...e.values()].every(x=>x.stats.active===0&&x.stats.stops===1));
});
test('independent startup failures and authentication failure leave healthy provider running',async()=>{
 const {manager:m,entries:e}=fixtureManager({'fixture-a':{fail:Error('connection failure')},'fixture-b':{fail:Object.assign(Error('unauthorized'),{status:401})}});let got=0;
 const result=await m.startMany([spec('fixture-a'),spec('fixture-b'),{...spec('fixture-c'),options:{onTick:()=>got++}}]);assert.deepEqual(result.map(x=>x.status),['rejected','rejected','fulfilled']);e.get('fixture-c').emit(1);assert.equal(got,1);assert.equal(m.health().connections,1);await m.dispose();
});
test('shared subscription reference counting, duplicate owner rejection, independent timeframe ownership and final cleanup',async()=>{
 const {manager:m,entries:e}=fixtureManager(),a=e.get('fixture-a');const got=[];
 const off=await m.subscribe('fixture-a','FIXTURE',{consumerId:'chart-a',resolution:'1',onTick:q=>got.push('a')});
 const second=await m.subscribe('fixture-a','FIXTURE',{consumerId:'chart-b',resolution:'5',onTick:q=>got.push('b')});
 await assert.rejects(m.subscribe('fixture-a','FIXTURE',{consumerId:'chart-a'}),/DUPLICATE_CONSUMER/);assert.equal(a.stats.starts,1);assert.deepEqual(a.stats.changes,[['1','5']]);a.emit(1);assert.deepEqual(got,['a','b']);await off();a.emit(2);assert.deepEqual(got,['a','b','b']);assert.equal(a.stats.active,1);assert.deepEqual(a.stats.changes.at(-1),['5']);await second();await second();assert.equal(a.stats.active,0);assert.equal(a.stats.stops,1);assert.equal(m.health().subscriptions,0);await m.dispose();
});
test('same-symbol handoff retains physical connection; old callbacks removed before timeframe change',async()=>{
 const {manager:m,entries:e}=fixtureManager(),a=e.get('fixture-a');let old=0,current=0;
 const stop=await m.subscribe('fixture-a','FIXTURE',{resolution:'1',onTick:()=>old++});const release=m.retain('fixture-a','FIXTURE');await stop();a.emit(1);assert.equal(old,0);
 const next=await m.subscribe('fixture-a','FIXTURE',{resolution:'5',onTick:()=>current++});release();assert.equal(a.stats.starts,1);a.emit(2);assert.equal(current,1);assert.deepEqual(a.stats.changes.at(-1),['5']);await next();await m.dispose();
});
test('cancel startup, remove listener, reject obsolete callbacks and release slot for symbol switch',async()=>{
 const {manager:m,entries:e}=fixtureManager({'fixture-a':{delay:30}});const c=new AbortController();let got=0;const p=m.subscribe('fixture-a','FIXTURE',{signal:c.signal,onTick:()=>got++});c.abort();await assert.rejects(p,/Cancelled/);assert.equal(m.health().listenerCount,0);assert.equal(m.health().connections,0);const a=e.get('fixture-a');a.emit(1);assert.equal(got,0);const stop=await m.subscribe('fixture-a','SECOND');assert.equal(a.stats.active,1);await stop();await m.dispose();
});
test('enforce provider, subscription and consumer bounds before creating excess connections',async()=>{
 const {manager:m,entries:e}=fixtureManager({}, {providers:2,subscriptions:2,consumersPerSubscription:1});const a=await m.subscribe('fixture-a','FIXTURE'),b=await m.subscribe('fixture-b','FIXTURE');await assert.rejects(m.subscribe('fixture-c','FIXTURE'),/PROVIDER_LIMIT/);await assert.rejects(m.subscribe('fixture-a','SECOND'),/SUBSCRIPTION_LIMIT/);await assert.rejects(m.subscribe('fixture-a','FIXTURE'),/CONSUMER_LIMIT/);await assert.rejects(m.subscribe('fixture-a','UNKNOWN'),/UNSUPPORTED_INSTRUMENT/);assert.equal(e.get('fixture-c').stats.starts,0);await a();await b();await m.dispose();
});
test('independent rate limit, bounded request count and abort; other provider remains available',async()=>{
 let count=0;const {manager:m}=fixtureManager({'fixture-a':{rest:async()=>{count++;throw Object.assign(Error('limited'),{status:429,retryAt:Date.now()+5000});}}},{requestsPerMinute:2});
 const a=m.view('fixture-a'),b=m.view('fixture-b');await assert.rejects(a.latest('FIXTURE'),e=>e.status===429);await assert.rejects(a.latest('FIXTURE'),e=>e.status===429);assert.equal(count,1);assert.equal((await b.latest('FIXTURE')).provider,'fixture-b');await b.latest('FIXTURE');await assert.rejects(b.latest('FIXTURE'),/REQUEST_RATE_BUDGET/);assert.equal(m.health().pendingRequests,0);await m.dispose();
});
test('pending request budget rejects overflow without queuing; disposal aborts accepted requests',async()=>{
 const {manager:m}=fixtureManager({'fixture-a':{rest:(s,signal)=>new Promise((resolve,reject)=>{signal.addEventListener('abort',()=>reject(Error('Cancelled')),{once:true});})}},{pendingRequests:1});const a=m.view('fixture-a'),p=a.latest('FIXTURE');await pause(0);await assert.rejects(m.view('fixture-b').latest('FIXTURE'),/REQUEST_BUDGET/);const rejection=assert.rejects(p,/Cancelled/);await m.dispose();await rejection;assert.equal(m.health().pendingRequests,0);
});
test('slow async consumer backpressure and explicit overflow quarantine do not stop healthy consumer or providers',async()=>{
 const {manager:m,entries:e}=fixtureManager({}, {queue:2});let release,fast=0,other=0,overflow=0,reconciled=false;const a=e.get('fixture-a');
 const slow=await m.subscribe('fixture-a','FIXTURE',{onTick:()=>new Promise(r=>release=r),onOverflow:x=>{assert.equal(x.historyReconciliationRequired,true);overflow++;},onResync:()=>reconciled});
 await m.subscribe('fixture-a','FIXTURE',{onTick:()=>fast++});await m.subscribe('fixture-b','FIXTURE',{onTick:()=>other++});
 for(let i=1;i<=6;i++)a.emit(i);e.get('fixture-b').emit(1);assert.equal(fast,6);assert.equal(other,1);assert.equal(overflow,1);assert.equal(m.health().peakQueue,2);assert.equal(m.health().overflow,1);release();await pause(0);a.emit(7);assert.equal(fast,7);assert.equal(m.health().providers.find(x=>x.id==='fixture-a').queue,0);await slow();await m.dispose();
});
test('normalized validation, independent dedup, reconnect events, cancelled ownership and cleanup',async()=>{
 const {manager:m,entries:e}=fixtureManager();let aCount=0,bCount=0,resync=0,states=[];const a=e.get('fixture-a'),b=e.get('fixture-b');
 const off=await m.subscribe('fixture-a','FIXTURE',{onTick:()=>aCount++,onResync:()=>{resync++;return true;},onStatus:s=>states.push(s)});await m.subscribe('fixture-b','FIXTURE',{onTick:()=>bCount++});
 a.emit(1);a.emit(1);a.emit(0);a.emit(2,{bid:NaN});b.emit(1);assert.equal(aCount,1);assert.equal(bCount,1);assert.equal(a.adapter.health().duplicates,1);assert.equal(a.adapter.health().outOfOrder,1);assert.equal(a.adapter.health().invalid,1);
 a.status('reconnecting');await a.resync();a.status('connected');a.emit(3);assert.equal(resync,1);assert.equal(aCount,2);assert.ok(states.includes('reconnecting'));assert.equal(m.health().providers[0].reconnections,1);await off();a.emit(4);assert.equal(aCount,2);assert.equal(a.adapter.health().dedupEntries,0);await m.dispose();assert.equal(m.health().listenerCount,0);
});
test('authoritative server factory rejects unknown and unauthorized providers before network or credentials',async()=>{const m=createParallelProviderManager({fetcher:()=>{throw Error('Network forbidden');}});for(const id of ['oanda','lmax','finnhub','coinbase-exchange','unknown'])await assert.rejects(m.subscribe(id,'XAUUSD'),/ineligible|UNKNOWN_PROVIDER/i);await assert.rejects(m.subscribe('biquote','UNKNOWN_SYMBOL'),/Unverified/);assert.equal(m.health().connections,0);await m.dispose();});
test('actual accepted Biquote transport fixture uses same socket for candle subscription handoff and restores desired intervals only',async()=>{
 let starts=0,stops=0;const calls=[],handlers={};const connection={on:(n,f)=>handlers[n]=f,onclose:f=>handlers.close=f,onreconnecting:f=>handlers.reconnecting=f,onreconnected:f=>handlers.reconnected=f,start:async()=>starts++,stop:async()=>stops++,invoke:async(...a)=>calls.push(a)};class Builder{withUrl(){return this;}withAutomaticReconnect(){return this;}build(){return connection;}}
 const m=parallel.createExistingBiquoteManager({signalR:{HubConnectionBuilder:Builder},automaticReconnect:true}),v=m.view('biquote');const off=await v.subscribe('XAUUSD',{resolution:'1'}),hold=v.retain('XAUUSD');await off();const next=await v.subscribe('XAUUSD',{resolution:'5'});hold();assert.equal(starts,1);assert.ok(calls.some(c=>c[0]==='UnsubscribeCandles'&&c[2]==='1m'));assert.ok(calls.some(c=>c[0]==='SubscribeCandles'&&c[2]==='5m'));calls.length=0;handlers.reconnecting();await handlers.reconnected();assert.deepEqual(calls,[['Subscribe',['XAUUSD']],['SubscribeCandles',['XAUUSD'],'5m']]);await next();assert.equal(stops,1);await m.dispose();
});

test('async overflow recovery waits for in-flight delivery before reconciliation; explicit successful resync restores delivery',async()=>{
 const {manager:m,entries:e}=fixtureManager({}, {queue:1});let unblock,received=0,resync=0;const a=e.get('fixture-a');
 await m.subscribe('fixture-a','FIXTURE',{onTick:()=>{received++;if(received===1)return new Promise(r=>unblock=r);},onResync:()=>{resync++;return true;}});
 a.emit(1);a.emit(2);a.emit(3);assert.equal(resync,0);assert.equal(received,1);unblock();await pause(0);assert.equal(resync,1);a.emit(4);assert.equal(received,2);await m.dispose();
});
test('consumer cannot mutate shared normalized events before delivery to another consumer',async()=>{
 const {manager:m,entries:e}=fixtureManager();let second;
 await m.subscribe('fixture-a','FIXTURE',{onTick:q=>{assert.ok(Object.isFrozen(q));assert.throws(()=>q.provider='other',TypeError);}});
 await m.subscribe('fixture-a','FIXTURE',{onTick:q=>second=q.provider});e.get('fixture-a').emit(1);assert.equal(second,'fixture-a');await m.dispose();
});
test('startup deadline cancels a slow independent connection while a healthy provider delivers',async()=>{
 const {manager:m,entries:e}=fixtureManager({'fixture-a':{delay:200}},{startupMs:30});let count=0;const result=m.startMany([spec('fixture-a'),{...spec('fixture-b'),options:{onTick:()=>count++}}]);await pause(10);e.get('fixture-b').emit(1);assert.equal(count,1);const out=await result;assert.equal(out[0].status,'rejected');assert.equal(out[1].status,'fulfilled');assert.equal(m.health().connections,1);await m.dispose();
});

test('disposing a provider view releases only that provider and prevents obsolete view requests',async()=>{const {manager:m,entries:e}=fixtureManager();let received=0;const a=m.view('fixture-a'),b=m.view('fixture-b');await a.subscribe('FIXTURE');await b.subscribe('FIXTURE',{onTick:()=>received++});await a.dispose();await a.dispose();assert.equal(e.get('fixture-a').stats.active,0);assert.equal(e.get('fixture-b').stats.active,1);e.get('fixture-b').emit(1);assert.equal(received,1);await assert.rejects(a.latest('FIXTURE'),/DISPOSED/);assert.equal(m.health().providers[0].instruments[0].instrument,'FIXTURE-B:FIXTURE');await m.dispose();assert.equal(m.health().connections,0);});
