const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('advanced-chart-preview/preview.js','utf8');
const a=source.indexOf('const {intervals,durations,historyCaps,'),b=source.indexOf('// Controllable chart adapter.',a);
const {createBiquoteFeed,retryDelayMs}=vm.runInNewContext(fs.readFileSync('advanced-chart-preview/biquote-core.js','utf8')+'\n'+source.slice(a,b)+';({createBiquoteFeed,retryDelayMs})',{Date,URLSearchParams,AbortController,AbortSignal,fetch});
test('honors seconds and HTTP-date Retry-After, falls back if header not exposed',()=>{
 const now=Date.parse('2026-12-04T12:00:00Z');
 assert.equal(retryDelayMs('7',429,now),7000);
 assert.equal(retryDelayMs(new Date(now+19000).toUTCString(),503,now),19000);
 assert.equal(retryDelayMs(null,429,now),60000);
 assert.equal(retryDelayMs('bad',503,now),10000);
});
test('429 rate limit blocks every REST endpoint until cooldown expires',async()=>{
 let now=Date.parse('2026-12-04T12:00:00Z'),calls=0;
 const feed=createBiquoteFeed({clock:()=>now,fetcher:async()=>{calls++;return calls===1?{ok:false,status:429,headers:{get:()=> '5'}}:{ok:true,json:async()=>[{name:'XAUUSD'}]};}});
 await assert.rejects(feed.latest('XAUUSD'),e=>e.status===429&&e.retryAt===now+5000);
 assert.equal(feed.restBlockedUntil(),now+5000);
 await assert.rejects(feed.candles('XAUUSD','1',100),e=>e.status===429);
 now+=4999;await assert.rejects(feed.active(),e=>e.status===429);assert.equal(calls,1);
 now++;assert.equal((await feed.active())[0].symbol,'XAUUSD');assert.equal(calls,2);
});
test('503 without exposed header backs off; 404 does not impose global cooldown',async()=>{
 let now=100000,calls=0;
 const feed=createBiquoteFeed({clock:()=>now,fetcher:async()=>({ok:false,status:++calls===1?503:404,headers:{get:()=>null}})});
 await assert.rejects(feed.active(),e=>e.status===503&&e.retryAt===110000);
 await assert.rejects(feed.latest('EURUSD'),e=>e.status===503);assert.equal(calls,1);
 now=110000;await assert.rejects(feed.latest('EURUSD'),e=>e.status===404);
 await assert.rejects(feed.active(),e=>e.status===404);assert.equal(calls,3);
});
