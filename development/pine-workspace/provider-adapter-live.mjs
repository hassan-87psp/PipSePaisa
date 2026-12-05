// Bounded genuine Biquote adapter acceptance, existing read-only scope. No stored or logged prices.
import assert from 'node:assert/strict';import * as signalR from '@microsoft/signalr';
import {createProviderAdapter} from './provider-adapter.mjs';
const feed=createProviderAdapter('biquote',{signalR});const results=[];
try{
 const catalogue=await feed.active(AbortSignal.timeout(15000));
 for(const symbol of ['XAUUSD','EURUSD','GBPUSD','USDJPY','BTCUSD','ETHUSD']){
  const q=await feed.latest(symbol,AbortSignal.timeout(15000),{allowStale:true}),rows=await feed.candles(symbol,'1',5,AbortSignal.timeout(15000));
  assert.equal(q.provider,'biquote');assert.equal(q.instrument,'BIQUOTE:'+symbol);assert.equal(q.symbol,symbol);assert.equal(q.mid,q.bid+(q.ask-q.bid)/2);assert.equal(q.lastTraded,null);assert.ok(q.receivedAt>=q.time-10000);
  assert.ok(rows.length>0);for(const c of rows){assert.equal(c.provider,'biquote');assert.equal(c.instrument,q.instrument);assert.equal(c.timeframe,'M1');assert.equal(c.actualVolume,null);assert.ok(c.high>=Math.max(c.open,c.close)&&c.low<=Math.min(c.open,c.close));}
  results.push({symbol,marketState:q.marketState,listedActive:catalogue.some(x=>x.symbol===symbol),bars:rows.length,quote:'validated',timestamp:'explicit UTC',priceBasis:q.priceBasis,volumeTypes:[...new Set(rows.map(c=>c.volumeType))]});
 }
 console.log('NORMALIZED LIVE ACCEPTANCE '+JSON.stringify(results));
 const timeframes=[];for(const symbol of ['XAUUSD','BTCUSD'])for(const resolution of ['1','5','15','30','60','240','D']){const rows=await feed.candles(symbol,resolution,3,AbortSignal.timeout(15000));assert.ok(rows.length);assert.ok(rows.every(c=>c.provider==='biquote'&&c.providerSymbol===symbol&&c.resolution===resolution&&c.closeTime>=c.openTime));timeframes.push(symbol+':'+resolution);}console.log('NORMALIZED TIMEFRAMES '+JSON.stringify(timeframes));
 const open=results.find(x=>['BTCUSD','ETHUSD'].includes(x.symbol)&&x.marketState==='open');assert.ok(open,'No open supported crypto for live streaming');let count=0,first=null,distinct=false;const off=await feed.subscribe(open.symbol,{onTick(q){assert.equal(q.instrument,'BIQUOTE:'+open.symbol);if(first===null)first=q.mid;else if(q.mid!==first)distinct=true;count++;}});
 await new Promise(r=>setTimeout(r,15000));await off();assert.ok(count>=2&&distinct,'Actual changing crypto ticks not demonstrated');console.log('NORMALIZED STREAM '+JSON.stringify({symbol:open.symbol,count,distinctMovement:distinct,health:feed.health()}));
}finally{await feed.dispose();}
