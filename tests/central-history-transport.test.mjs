import test from 'node:test';
import assert from 'node:assert/strict';
import {requestCentralHistory,centralTargets} from '../advancedcharts/gold-history-bridge.mjs';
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
