import test from 'node:test';
import assert from 'node:assert/strict';
import {createBiquoteFeed,applyTick,normalizeTick} from './biquote-feed.mjs';
const raw={openTime:'2026-12-04T12:00:00Z',open:3650,high:3655,low:3649,close:3652,tickVolume:10,isOpen:true};
test('history uses provider H4, UTC, chronological candles and no credentials',async()=>{
 let url;
 const feed=createBiquoteFeed({fetcher:async(u,o)=>{url=new URL(u);assert.equal(o.credentials,'omit');return Response.json({symbol:'XAUUSD',interval:'4h',bars:[raw,{...raw,openTime:'2026-12-04T08:00:00Z',isOpen:false}]});}});
 const bars=await feed.candles('XAUUSD','240',100);
 assert.equal(url.searchParams.get('interval'),'4h');assert.equal(bars[0].openTime,Date.parse('2026-12-04T08:00:00Z'));assert.equal(bars[1].close,3652);
 await assert.rejects(feed.candles('XAUUSD','W'),/Unsupported/);
});
test('tick aggregation keeps true OHLC, rejects earlier buckets and does not fill gaps',()=>{
 const tick=normalizeTick({symbol:'XAUUSD',time:'2026-12-04T12:01:10Z',bid:3650,ask:3652},'XAUUSD');
 assert.equal(tick.mid,3651);
 let c=applyTick(null,tick,'1');
 c=applyTick(c,{...tick,mid:3654,time:tick.time+1000},'1');assert.equal(c.high,3654);assert.equal(c.open,3651);
 const later=applyTick(c,{...tick,time:tick.time+180000},'1');assert.equal(later.openTime-c.openTime,180000);assert.equal(later.volume,1);
 assert.equal(applyTick(later,tick,'1'),later);
 assert.equal(normalizeTick({...tick,time:new Date(tick.time).toISOString(),bid:5,ask:4},'XAUUSD'),null);
});
test('stream subscribes only selected symbol, ignores stale messages and resubscribes on reconnect',async()=>{
 const callbacks={},calls=[],received=[];let stopped=false;
 const conn={on:(n,f)=>callbacks[n]=f,onreconnecting:f=>callbacks.reconnecting=f,onreconnected:f=>callbacks.reconnected=f,onclose:f=>callbacks.close=f,start:async()=>{},stop:async()=>{stopped=true;},invoke:async(...a)=>calls.push(a)};
 class Builder{withUrl(){return this;}withAutomaticReconnect(){return this;}build(){return conn;}}
 const feed=createBiquoteFeed({signalR:{HubConnectionBuilder:Builder}});
 let resync=0;
 const stop=await feed.subscribe('XAUUSD',{onTick:x=>received.push(x),onResync:()=>{resync++;}});
 const rawTick={symbol:'XAUUSD',time:'2026-12-04T12:00:02Z',bid:3650,ask:3652};
 callbacks.ReceiveTick(rawTick);callbacks.ReceiveTick({...rawTick,symbol:'EURUSD'});callbacks.ReceiveTick({...rawTick,time:'2026-12-04T12:00:01Z'});
 assert.equal(received.length,1);await callbacks.reconnected();assert.deepEqual(calls,[['Subscribe',['XAUUSD']],['Subscribe',['XAUUSD']]]);assert.equal(resync,1);await stop();assert.equal(stopped,true);
});
