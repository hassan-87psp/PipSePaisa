import test from 'node:test';
import assert from 'node:assert/strict';
import {createOwnerArchiveBridge,validateArchiveQuery} from '../advancedcharts/owner-archive-bridge.mjs';
const now=Date.UTC(2025,0,2),before=Date.UTC(2025,0,1),query={symbol:'XAUUSD',interval:'1m',before,limit:2,open:100,high:102,low:99,close:101,source:'not-reported'};
const page=(q=query)=>({compatible:true,provider:'biquote',symbol:q.symbol,interval:q.interval,continuityGuaranteed:false,bars:[{openTime:new Date(q.before-60000).toISOString(),open:99,high:102,low:98,close:100,tickVolume:5,source:q.source,isOpen:false}]});
function setup({deferred=false,maxPages=2}={}){
 let time=now,allowed=true,current=true;
 const calls=[],replies=[];
 const client={rpc(name,args){let resolve;const promise=new Promise(r=>resolve=r);const c={name,args,resolve,signal:null};calls.push(c);if(name==='psp_private_chart_access_v1')resolve({data:allowed});else if(!deferred)resolve({data:page({...query,symbol:args.p_symbol,interval:args.p_interval,before:args.p_before,source:args.p_source})});promise.abortSignal=s=>{c.signal=s;return promise;};return promise;}};
 const bridge=createOwnerArchiveBridge({client,clock:()=>time,maxPages,ttl:30000});
 const load=(requestId,q=query,owner='owner-a')=>bridge.load({owner,requestId,query:q,isCurrent:()=>current,reply:r=>replies.push({requestId,...r})});
 return {calls,replies,bridge,load,setTime:t=>time=t,deny:()=>allowed=false,close:()=>current=false};
}
test('strict input validation rejects malformed instrument, invalid range and malformed OHLC',()=>{for(const q of [{...query,symbol:'../UNKNOWN'},{...query,before:before+1},{...query,before:now+60000},{...query,high:90},{...query,limit:1001},{...query,extra:1}])assert.throws(()=>validateArchiveQuery(q,now));assert.equal(validateArchiveQuery(query,now).symbol,'XAUUSD');assert.equal(validateArchiveQuery({...query,symbol:'GBPUSD'},now).symbol,'GBPUSD');});
test('latest request aborts stale symbol request and ignores its eventual response',async()=>{const s=setup({deferred:true});const a=s.load(1);const b=s.load(2,{...query,symbol:'EURUSD'});assert.equal(s.calls[0].signal.aborted,true);s.calls[1].resolve({data:page({...query,symbol:'EURUSD'})});await b;s.calls[0].resolve({data:page()});await a;assert.deepEqual(s.replies.map(r=>[r.requestId,r.value.symbol]),[[2,'EURUSD']]);});
test('cache hit requires fresh owner gate, expiry refreshes, response clone protects cache',async()=>{const s=setup();await s.load(1);s.replies[0].value.bars[0].open=1;await s.load(2);assert.equal(s.calls[1].name,'psp_private_chart_access_v1');assert.equal(s.replies[1].value.bars[0].open,99);s.setTime(now+31000);await s.load(3);assert.equal(s.calls[2].name,'psp_market_archive_older_v1');s.deny();await s.load(4);assert.deepEqual(s.replies.at(-1),{requestId:4,ok:false});});
test('owner change and logout remove cache and suppress previous in-flight data',async()=>{const s=setup({deferred:true});const a=s.load(1);s.bridge.reset();assert.equal(s.calls[0].signal.aborted,true);s.calls[0].resolve({data:page()});await a;assert.equal(s.replies.length,0);const b=s.load(1,query,'owner-b');s.calls[1].resolve({data:page()});await b;assert.equal(s.replies.length,1);s.close();await s.load(2,query,'owner-b');assert.equal(s.calls.length,2);});
test('rejects mixed source, future boundary, unordered rows and wrong provider',async()=>{for(const mutate of [p=>p.bars[0].source='other',p=>p.bars[0].openTime=new Date(before).toISOString(),p=>p.provider='other',p=>p.bars.push({...p.bars[0]})]){const s=setup({deferred:true});const p=page();mutate(p);const a=s.load(1);s.calls[0].resolve({data:p});await a;assert.deepEqual(s.replies,[{requestId:1,ok:false}]);}});
test('empty/incompatible pages are not negatively cached',async()=>{const s=setup({deferred:true});const a=s.load(1);s.calls[0].resolve({data:{compatible:false,bars:[]}});await a;const b=s.load(2);assert.equal(s.calls.length,2);s.calls[1].resolve({data:page()});await b;assert.equal(s.replies[1].value.compatible,true);});
test('bounded LRU and source-sensitive exact anchor',async()=>{const s=setup({maxPages:2});await s.load(1);await s.load(2,{...query,source:'other'});await s.load(3,{...query,symbol:'EURUSD'});await s.load(4);assert.equal(s.calls[3].name,'psp_market_archive_older_v1');});

test('explicit cancellation aborts matching request only, preserves valid cached page and rejects late reply',async()=>{const s=setup({deferred:true});const a=s.load(1);assert.equal(s.bridge.cancel('owner-b',1),false);assert.equal(s.bridge.cancel('owner-a',2),false);assert.equal(s.bridge.cancel('owner-a',1),true);assert.equal(s.calls[0].signal.aborted,true);s.calls[0].resolve({data:page()});await a;assert.equal(s.replies.length,0);const b=s.load(2);s.calls[1].resolve({data:page()});await b;await s.load(3);assert.equal(s.calls[2].name,'psp_private_chart_access_v1');assert.equal(s.replies.length,2);});

test('central preferred reader is cancellable and retains protected exact-anchor fallback',async()=>{
 let fallback=0;const client={rpc:async()=>{fallback++;return {data:page()};}};const replies=[];let read=0;
 const bridge=createOwnerArchiveBridge({client,clock:()=>now,readCentral:async({query:q,signal})=>{assert.ok(!signal.aborted);return ++read===1?page(q):null;}});
 await bridge.load({owner:'owner',requestId:1,query,isCurrent:()=>true,reply:r=>replies.push(r)});
 assert.equal(fallback,0);assert.equal(replies[0].ok,true);
 await bridge.load({owner:'owner',requestId:2,query:{...query,limit:3},isCurrent:()=>true,reply:r=>replies.push(r)});
 assert.equal(fallback,1);assert.equal(replies[1].ok,true);
});
