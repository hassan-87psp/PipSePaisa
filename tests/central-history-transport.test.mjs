import test from 'node:test';
import assert from 'node:assert/strict';
import {requestCentralHistory,centralTargets,centralTargetForResolution,requestCentralNativeOlder,requestCentralNativeSeed,requestAutomaticGoldHistory} from '../advancedcharts/gold-history-bridge.mjs';
const base=Date.UTC(2024,0,1),q={symbol:'XAUUSD',target:'M1',start:base,end:base+120000,limit:10,direction:'backward'};
const bar={instrument:'XAUUSD',resolution:'M1',provider:'fixture',upstreamSource:'fixture-upstream',sourceSymbol:'GOLD',priceBasis:'bid',calendarId:'fixture-calendar',sourceTimezone:'UTC',closed:true,completion:'closed',openTime:base,endTime:base+60000,open:100,high:102,low:99,close:101,volume:null};
const page={symbol:q.symbol,target:q.target,seriesId:1,provider:bar.provider,upstreamSource:bar.upstreamSource,priceBasis:bar.priceBasis,calendarId:bar.calendarId,sourceResolution:'M1',origin:'native',continuityGuaranteed:false,bars:[bar],previousCursor:null,nextCursor:null};
const client={auth:{getSession:async()=>({data:{session:{user:{id:'owner'},access_token:'fixture.token'}}})}};
const options={client,owner:'owner',isCurrent:()=>true,query:q,signal:new AbortController().signal};
test('owner transport uses private endpoint and validates all nineteen target identifiers (including M20 and M45)',async()=>{
 assert.equal(centralTargets.length,19);assert.ok(centralTargets.includes('M20'));let call;
 const result=await requestCentralHistory({...options,request:async(url,init)=>{call={url,init};return {ok:true,json:async()=>page};}});
 assert.equal(JSON.parse(call.init.body).mode,'central-history');assert.equal(call.init.headers.Authorization,'Bearer fixture.token');assert.equal(call.init.cache,'no-store');assert.equal(result.bars.length,1);
});
test('stale, unauthorized, conflicting source and malformed cursor responses fail closed',async()=>{
 let called=false;await assert.rejects(requestCentralHistory({...options,owner:'other',request:async()=>{called=true;}}),/Access denied/);assert.equal(called,false);
 for(const response of [{...page,bars:[{...bar,upstreamSource:'other'}]},{...page,previousCursor:{symbol:'EURUSD'}},{...page,bars:[bar,bar]}])await assert.rejects(requestCentralHistory({...options,request:async()=>({ok:true,json:async()=>response})}),/Invalid/);
 let active=true;await assert.rejects(requestCentralHistory({...options,isCurrent:()=>active,request:async()=>{active=false;return {ok:true,json:async()=>page};}}),/cancelled/);
});

test('M20 central transport accepts elapsed observed UTC aggregate only with explicit incomplete-session metadata',async()=>{
 const query={...q,target:'M20',end:base+1200000};
 const m20={...bar,resolution:'M20',endTime:query.end,completion:'observed',origin:'aggregated'};
 const observed={...page,target:'M20',origin:'aggregated',sourceResolution:'M5',sessionCompletenessVerified:false,bars:[m20]};
 const request=p=>async()=>({ok:true,json:async()=>p});
 assert.equal((await requestCentralHistory({...options,query,request:request(observed)})).bars[0].resolution,'M20');
 for(const p of [{...observed,sessionCompletenessVerified:true},{...observed,origin:'native'},{...observed,bars:[{...m20,closed:false}]}])await assert.rejects(requestCentralHistory({...options,query,request:request(p)}),/Invalid/);
});

test('all 19 chart selections address the central API without legacy timeframe substitution',()=>{
 assert.deepEqual(Object.values(centralTargetForResolution),centralTargets);
});
test('native history uses the central endpoint and preserves exact archived overlap',async()=>{
 const before=base+60000,query={symbol:'XAUUSD',interval:'1m',before,limit:2,open:100,high:102,low:99,close:101,source:'not-reported'};
 const b={...bar,provider:'biquote',upstreamSource:'not-reported',priceBasis:'provider-ohlc',sourceSymbol:'XAUUSD',volumeType:'tick',volume:5};
 const anchor={...b,openTime:before,endTime:before+60000};
 const p={...page,provider:'biquote',upstreamSource:'not-reported',priceBasis:'provider-ohlc',bars:[b,anchor]};
 let queried;const args={...options,query,clock:()=>base+86400000,request:async(url,init)=>{queried=JSON.parse(init.body);return {ok:true,json:async()=>p};}};
 const result=await requestCentralNativeOlder(args);assert.equal(queried.mode,'central-history');assert.equal(queried.query.target,'M1');assert.equal(queried.query.source,'biquote');assert.equal(result.bars.length,1);assert.equal(result.bars[0].openTime,new Date(base).toISOString());assert.equal(result.bars[0].tickVolume,5);
 assert.equal(await requestCentralNativeOlder({...args,query:{...query,close:100}}),null);
 assert.equal(await requestCentralNativeOlder({...args,request:async()=>({ok:true,json:async()=>({...p,provider:'other',bars:p.bars.map(r=>({...r,provider:'other'}))})})}),null);
});

test('native starter is bounded, authenticated and accepts only native direct-product Biquote closed candles',async()=>{
 const b={...bar,provider:'biquote',upstreamSource:'not-reported',priceBasis:'provider-ohlc',sourceSymbol:'XAUUSD',volumeType:'tick',volume:5};
 const p={...page,provider:'biquote',upstreamSource:'not-reported',priceBasis:'provider-ohlc',rightsState:'direct-product',bars:[b]};
 const args={...options,query:{symbol:'XAUUSD',resolution:'1'},clock:()=>base+86400000,request:async(url,init)=>{const q=JSON.parse(init.body).query;assert.equal(q.limit,200);assert.equal(q.target,'M1');assert.equal(q.source,'biquote');assert.equal(init.headers.Authorization,'Bearer fixture.token');return {ok:true,json:async()=>p};}};
 const result=await requestCentralNativeSeed(args);assert.equal(result.length,1);assert.equal(result[0].providerClosed,true);assert.equal(result[0].isOpen,false);assert.equal(result[0].open,b.open);
 for(const wrong of [{...p,rightsState:'approved'},{...p,provider:'other',bars:[{...b,provider:'other'}]}])assert.equal(await requestCentralNativeSeed({...args,request:async()=>({ok:true,json:async()=>wrong})}),null);
 assert.equal(await requestCentralNativeSeed({...args,query:{symbol:'XAUUSD',resolution:'20'}}),null);
});


test('explicit Gold source is passed through only for XAUUSD and known sources',async()=>{let sent;const request=async(url,init)=>{sent=JSON.parse(init.body).query;return {ok:true,json:async()=>page};};await requestCentralHistory({...options,query:{...q,source:'owner-upload'},request});assert.equal(sent.source,'owner-upload');for(const query of [{...q,source:'unknown'},{...q,symbol:'EURUSD',source:'biquote'}])await assert.rejects(requestCentralHistory({...options,query,request}),/Invalid/);});

test('automatic Gold page compares both sources, prefers whole Biquote bar and retains provenance',async()=>{
 const query={...q,target:'H1',end:base+10800000,limit:3};
 const mk=(provider,t,close)=>({...bar,resolution:'H1',provider,openTime:t,endTime:t+3600000,close,high:110});
 const calls=[];
 const request=async(url,init)=>{const source=JSON.parse(init.body).query.source;calls.push(source);const bars=source==='owner-upload'?[mk(source,base,101),mk(source,base+3600000,102)]:[mk(source,base+3600000,105),mk(source,base+7200000,106)];return {ok:true,json:async()=>({...page,target:'H1',sourceResolution:'H1',provider:source,bars})};};
 const p=await requestAutomaticGoldHistory({...options,query,request});
 assert.deepEqual(calls.sort(),['biquote','owner-upload']);assert.equal(p.provider,'gold-composite');assert.equal(p.seriesId,null);assert.deepEqual(p.bars.map(x=>[x.provider,x.close]),[['owner-upload',101],['biquote',105],['biquote',106]]);assert.equal(p.continuityGuaranteed,false);
});

test('automatic Gold pagination does not skip another source beyond a truncated source edge',async()=>{
 const start=base,end=base+8*3600000,limit=2,target='H1';
 const observations={'owner-upload':[0,1,2,3,4,5,6],'biquote':[1,3,7]};
 const request=async(url,init)=>{const q=JSON.parse(init.body).query,source=q.source,all=observations[source].filter(i=>base+i*3600000>=q.start&&base+(i+1)*3600000<=q.end),back=q.direction==='backward',chosen=back?all.slice(-q.limit):all.slice(0,q.limit),seriesId=source==='biquote'?2:1,bars=chosen.map(i=>({...bar,resolution:target,provider:source,openTime:base+i*3600000,endTime:base+(i+1)*3600000,close:source==='biquote'?103:101,high:105}));const cursor=time=>({symbol:q.symbol,target,seriesId,rangeStart:q.start,rangeEnd:q.end,direction:q.direction,time});return {ok:true,json:async()=>({...page,target,sourceResolution:target,provider:source,seriesId,bars,previousCursor:back&&all.length>chosen.length?cursor(bars[0].openTime):null,nextCursor:!back&&all.length>chosen.length?cursor(bars.at(-1).endTime):null})};};
 for(const direction of ['backward','forward']){
  let a=start,z=end;const seen=[];
  for(let n=0;n<12;n++){const p=await requestAutomaticGoldHistory({...options,query:{symbol:'XAUUSD',target,start:a,end:z,limit,direction},request});seen.push(...p.bars.map(b=>[Math.round((b.openTime-base)/3600000),b.provider]));const c=direction==='backward'?p.previousCursor:p.nextCursor;if(!c)break;if(direction==='backward'){assert.ok(c.time<z);z=c.time;}else{assert.ok(c.time>a);a=c.time;}}
  assert.deepEqual(seen.sort((a,b)=>a[0]-b[0]),[[0,'owner-upload'],[1,'biquote'],[2,'owner-upload'],[3,'biquote'],[4,'owner-upload'],[5,'owner-upload'],[6,'owner-upload'],[7,'biquote']]);
 }
});
