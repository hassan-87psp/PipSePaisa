import test from 'node:test';
import assert from 'node:assert/strict';
import {aggregateCompleteDaily} from './daily-aggregation.mjs';
import {createSnapshotLoader} from './snapshot-loader.mjs';
const DAY=86400000,start=Date.UTC(2024,0,1),rows=Array.from({length:61},(_,i)=>({openTime:start+i*DAY,closeTime:start+(i+1)*DAY-1,open:100+i,high:102+i,low:99+i,close:101+i,volume:10}));
const options={symbolInfo:{timezone:'UTC',session:'24x7'},allowDerived:true,asOf:Date.UTC(2024,2,1)};
test('completed UTC weeks and leap-year months preserve OHLCV',()=>{
 const weeks=aggregateCompleteDaily(rows,'W',options);assert.equal(weeks.candles.length,8);assert.equal(weeks.incomplete.length,1);
 assert.deepEqual(weeks.candles[0],{openTime:start,closeTime:start+7*DAY-1,open:100,high:108,low:99,close:107,volume:70});
 const months=aggregateCompleteDaily(rows,'M',options);assert.equal(months.candles.length,2);assert.equal(months.candles[1].volume,290);assert.equal(months.incomplete.length,1);
});
test('missing day, unfinished period and unknown provider permission never create complete candles',()=>{
 const result=aggregateCompleteDaily(rows.filter((_,i)=>i!==2),'M',options);assert.equal(result.candles.length,1);assert.equal(result.incomplete[0].available,30);
 assert.equal(aggregateCompleteDaily(rows,'M',{...options,asOf:start+15*DAY}).candles.length,0);
 assert.throws(()=>aggregateCompleteDaily(rows,'W',{...options,allowDerived:false}),/approved/);
 assert.throws(()=>aggregateCompleteDaily(rows,'W',{...options,symbolInfo:{timezone:'America/New_York',session:'1700-1700'}}),/approved/);
});
test('loader exposes coverage and derives only explicitly allowed completed periods',async()=>{
 let calls=0;const loader=createSnapshotLoader({feed:{candles:async()=>{calls++;return rows;}},metadata:async()=>options.symbolInfo,now:()=>options.asOf,allowDerived:true});
 const snapshot=await loader.load({symbol:'BTCUSD',chartResolution:'D',candles:rows.slice(0,60),resolutions:['W','M'],minBars:2});
 assert.equal(snapshot.history.W.length,8);assert.equal(snapshot.history.M.length,2);assert.equal(calls,1);
 assert.equal(loader.coverage('BTCUSD','M').available,2);assert.equal(loader.coverage('BTCUSD','M').derived,true);loader.dispose();
});
