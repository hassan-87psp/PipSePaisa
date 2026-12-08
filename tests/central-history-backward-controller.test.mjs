import test from 'node:test';
import assert from 'node:assert/strict';
import {createBackwardHistoryController} from '../advancedcharts/central-history-backward-controller.mjs';
const base=Date.UTC(2024,0,1)/1000;
const page=({key,before,limit})=>({key,before,bars:Array.from({length:limit},(_,i)=>({time:before-(limit-i)*60,open:100,high:102,low:99,close:101})),nextBefore:before-limit*60,exhausted:false});
test('near-edge prefetch deduplicates requests and advances only verified cursor',async()=>{let calls=0;const states=[];const c=createBackwardHistoryController({fetchPage:async a=>{calls++;return page(a);},onState:s=>states.push(s)});c.reset('gold',base);assert.equal(await c.nearEdge({barsBefore:201}),null);await Promise.all([c.nearEdge({barsBefore:100}),c.older()]);assert.equal(calls,1);assert.equal(c.stats().oldest,base-60000);assert.equal(states[0].prefetch,true);await c.older();const w=c.publish(base-120000,base-60);assert.equal(w.rows.length,2000);assert.equal(w.continuityGuaranteed,false);});
test('network failure and malformed cursor remain retryable without losing history',async()=>{let calls=0;const c=createBackwardHistoryController({fetchPage:async a=>{calls++;if(calls===1)throw Error('offline');if(calls===2)return {...page(a),nextBefore:a.before};return page(a);}});c.reset('gold',base);await c.older();await c.older();assert.equal(c.stats().oldest,base);assert.equal(c.stats().rows,0);await c.older();assert.equal(c.stats().rows,1000);});
test('symbol switch aborts stale response even when transport ignores signal',async()=>{let resolve,signal;const c=createBackwardHistoryController({fetchPage:a=>{signal=a.signal;return new Promise(r=>{resolve=()=>r(page(a));});}});c.reset('gold',base);const pending=c.older();await Promise.resolve();c.reset('eur',base);assert.equal(signal.aborted,true);resolve();await pending;assert.equal(c.stats().identity,'eur');assert.equal(c.stats().rows,0);});
test('verified end stops requests and disposal releases memory',async()=>{let calls=0;const c=createBackwardHistoryController({fetchPage:async a=>{calls++;return {...page(a),exhausted:true};}});c.reset('gold',base);await c.older();await c.older();assert.equal(calls,1);assert.equal(c.stats().ended,true);c.dispose();assert.equal(c.stats().bytes,0);});

test('bounded refresh inserts newly recovered observations without dropping or modifying prior candles',async()=>{
 const c=createBackwardHistoryController({pageSize:5,maxPages:2,windowSize:10,fetchPage:async({key,before})=>({key,before,bars:[{time:before-180,open:100,high:102,low:99,close:101},{time:before-60,open:100,high:102,low:99,close:101}],nextBefore:before-180,exhausted:true})});c.reset('fixture',base);await c.older();
 const original=c.publish(base-180,base).rows;assert.equal(original.length,2);
 const recovered={...original[0],time:base-120};assert.equal(c.refresh({before:base,bars:[original[0],recovered,original[1]]}),true);
 assert.equal(c.publish(base-180,base).rows.length,3);
 assert.throws(()=>c.refresh({before:base,bars:original}),/removed/);
 assert.throws(()=>c.refresh({before:base,bars:[{...original[0],close:100},recovered,original[1]]}),/changed/);
 assert.equal(c.publish(base-180,base).rows.length,3);
 assert.throws(()=>c.refresh({before:base,bars:[{...original[0],time:base-600}]}),/removed/);
});
test('empty bounded derived scan advances without marking the archive exhausted',async()=>{
 let calls=0;const c=createBackwardHistoryController({fetchPage:async a=>++calls===1?{key:a.key,before:a.before,bars:[],nextBefore:a.before-3600,exhausted:false}:page(a)});
 c.reset('fixture',base);await c.older();assert.equal(c.stats().oldest,base-3600);assert.equal(c.stats().ended,false);await c.older();assert.equal(c.stats().rows,1000);
});

test('directional cache eviction permits forward refetch and never means exhausted history',async()=>{
 const c=createBackwardHistoryController({pageSize:2,maxPages:2,windowSize:4,fetchPage:async({key,before,limit})=>page({key,before,limit}),fetchForward:async({key,after,end,limit})=>({key,after,bars:Array.from({length:limit},(_,i)=>({time:after+i*60,open:100,high:102,low:99,close:101})),nextAfter:after+limit*60,exhausted:after+limit*60>=end})});
 c.reset('fixture',base);await c.older();await c.older();await c.older();
 assert.equal(c.stats().rows,4);assert.equal(c.stats().latest,base-120);assert.equal(c.stats().forwardEnded,false);
 assert.deepEqual(c.publish(base-360,base).rows.map(r=>r.time),[base-360,base-300,base-240,base-180]);
 await c.newer();assert.equal(c.stats().latest,base);assert.equal(c.stats().forwardEnded,true);
 assert.deepEqual(c.publish(base-360,base).rows.map(r=>r.time),[base-240,base-180,base-120,base-60]);
});

test('direct date reset preserves bounded forward navigation toward latest history',async()=>{
 const c=createBackwardHistoryController({pageSize:2,maxPages:2,windowSize:4,fetchPage:async({key,before,limit})=>page({key,before,limit}),fetchForward:async({key,after,end,limit})=>({key,after,bars:Array.from({length:limit},(_,i)=>({time:after+i*60,open:100,high:102,low:99,close:101})),nextAfter:after+limit*60,exhausted:after+limit*60>=end})});
 c.reset('fixture',base-360,{latestBefore:base});assert.equal(c.stats().forwardEnded,false);await c.older();await c.newer();assert.equal(c.stats().latest,base-240);await c.newer();await c.newer();assert.equal(c.stats().latest,base);assert.equal(c.stats().forwardEnded,true);assert.equal(c.stats().rows,4);
 assert.throws(()=>c.reset('fixture',base,{latestBefore:base-1}),/Invalid history reset/);
});
