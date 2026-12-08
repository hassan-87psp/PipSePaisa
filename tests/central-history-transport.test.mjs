import test from 'node:test';
import assert from 'node:assert/strict';
import {requestCentralHistory,centralTargets} from '../advancedcharts/gold-history-bridge.mjs';
const base=Date.UTC(2024,0,1),q={symbol:'XAUUSD',target:'M1',start:base,end:base+120000,limit:10,direction:'backward'};
const bar={instrument:'XAUUSD',resolution:'M1',provider:'fixture',upstreamSource:'fixture-upstream',sourceSymbol:'GOLD',priceBasis:'bid',calendarId:'fixture-calendar',sourceTimezone:'UTC',closed:true,completion:'closed',openTime:base,endTime:base+60000,open:100,high:102,low:99,close:101,volume:null};
const page={symbol:q.symbol,target:q.target,seriesId:1,provider:bar.provider,upstreamSource:bar.upstreamSource,priceBasis:bar.priceBasis,calendarId:bar.calendarId,sourceResolution:'M1',origin:'native',continuityGuaranteed:false,bars:[bar],previousCursor:null,nextCursor:null};
const client={auth:{getSession:async()=>({data:{session:{user:{id:'owner'},access_token:'fixture.token'}}})}};
const options={client,owner:'owner',isCurrent:()=>true,query:q,signal:new AbortController().signal};
test('owner transport uses private endpoint and validates all eighteen target identifiers',async()=>{
 assert.equal(centralTargets.length,18);let call;
 const result=await requestCentralHistory({...options,request:async(url,init)=>{call={url,init};return {ok:true,json:async()=>page};}});
 assert.equal(JSON.parse(call.init.body).mode,'central-history');assert.equal(call.init.headers.Authorization,'Bearer fixture.token');assert.equal(call.init.cache,'no-store');assert.equal(result.bars.length,1);
});
test('stale, unauthorized, conflicting source and malformed cursor responses fail closed',async()=>{
 let called=false;await assert.rejects(requestCentralHistory({...options,owner:'other',request:async()=>{called=true;}}),/Access denied/);assert.equal(called,false);
 for(const response of [{...page,bars:[{...bar,upstreamSource:'other'}]},{...page,previousCursor:{symbol:'EURUSD'}},{...page,bars:[bar,bar]}])await assert.rejects(requestCentralHistory({...options,request:async()=>({ok:true,json:async()=>response})}),/Invalid/);
 let active=true;await assert.rejects(requestCentralHistory({...options,isCurrent:()=>active,request:async()=>{active=false;return {ok:true,json:async()=>page};}}),/cancelled/);
});
