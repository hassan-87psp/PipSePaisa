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
 const tick=normalizeTick({symbol:'XAUUSD',timestamp:'2026-12-04T12:01:10Z',bid:3650,ask:3652},'XAUUSD');
 assert.equal(tick.mid,3651);
 let c=applyTick(null,tick,'1');
 c=applyTick(c,{...tick,mid:3654,time:tick.time+1000},'1');assert.equal(c.high,3654);assert.equal(c.open,3651);
 const later=applyTick(c,{...tick,time:tick.time+180000},'1');assert.equal(later.openTime-c.openTime,180000);assert.equal(later.volume,1);
 assert.equal(applyTick(later,tick,'1'),later);
 assert.equal(normalizeTick({...tick,timestamp:new Date(tick.time).toISOString(),bid:5,ask:4},'XAUUSD'),null);
});
test('stream subscribes only selected symbol, ignores stale messages and resubscribes on reconnect',async()=>{
 const callbacks={},calls=[],received=[];let stopped=false;
 const conn={on:(n,f)=>callbacks[n]=f,onreconnecting:f=>callbacks.reconnecting=f,onreconnected:f=>callbacks.reconnected=f,onclose:f=>callbacks.close=f,start:async()=>{},stop:async()=>{stopped=true;},invoke:async(...a)=>calls.push(a)};
 class Builder{withUrl(){return this;}withAutomaticReconnect(){return this;}build(){return conn;}}
 const feed=createBiquoteFeed({signalR:{HubConnectionBuilder:Builder}});
 let resync=0;
 const stop=await feed.subscribe('XAUUSD',{onTick:x=>received.push(x),onResync:()=>{resync++;}});
 const rawTick={symbol:'XAUUSD',timestamp:'2026-12-04T12:00:02Z',bid:3650,ask:3652};
 callbacks.ReceiveTick(rawTick);callbacks.ReceiveTick({...rawTick,symbol:'EURUSD'});callbacks.ReceiveTick({...rawTick,timestamp:'2026-12-04T12:00:01Z'});
 assert.equal(received.length,1);await callbacks.reconnected();assert.deepEqual(calls,[['Subscribe',['XAUUSD']],['Subscribe',['XAUUSD']]]);assert.equal(resync,1);await stop();assert.equal(stopped,true);
});

test('shared protocol uses actual quote timestamp, rejects timezone-less display time and closed bars stay immutable',()=>{
 const raw={symbol:'XAUUSD',timestamp:'2026-12-04T12:00:10Z',lastQuoteAt:'2026-12-04T12:00:02Z',time:'2026-12-04T14:00:10',bid:3650,ask:3652,marketState:'closed'};
 const q=normalizeTick(raw,'XAUUSD');assert.equal(q.time,Date.parse(raw.lastQuoteAt));assert.equal(q.marketState,'closed');
 assert.equal(normalizeTick({...raw,timestamp:raw.time},'XAUUSD'),null);
 assert.equal(normalizeTick({symbol:raw.symbol,time:raw.time,bid:1,ask:2},raw.symbol),null);
 const c={...applyTick(null,q,'1'),isOpen:false};assert.equal(applyTick(c,q,'1'),c);
});
test('shared history normalization uses closed duplicate precedence and accepts explicit volume alias',async()=>{
 const feed=createBiquoteFeed({fetcher:async()=>Response.json({symbol:'XAUUSD',interval:'1m',bars:[raw,{...raw,isOpen:false,tickVolume:undefined,volume:9}]})});
 const bars=await feed.candles('XAUUSD','1');assert.equal(bars.length,1);assert.equal(bars[0].isOpen,false);assert.equal(bars[0].volume,9);
});

test('prototype shares provider REST cooldown across latest, catalogue and history without credentials',async()=>{
 let now=Date.parse('2026-12-04T12:00:00Z'),calls=0;
 const feed=createBiquoteFeed({clock:()=>now,fetcher:async(u,o)=>{
  calls++;assert.equal(o.credentials,'omit');assert.equal(o.redirect,'error');assert.equal(o.cache,'no-store');assert.ok(o.signal);
  if(calls===1)return new Response('',{status:429,headers:{'Retry-After':'3'}});
  return Response.json([{name:'XAUUSD',description:'Gold',type:'metal'}]);
 }});
 await assert.rejects(feed.latest('XAUUSD'),e=>e.status===429&&e.retryAt===now+3000);
 await assert.rejects(feed.candles('XAUUSD','1'),e=>e.status===429);
 now+=2999;await assert.rejects(feed.active(),e=>e.status===429);assert.equal(calls,1);
 now++;assert.equal((await feed.active())[0].symbol,'XAUUSD');assert.equal(calls,2);
});
test('cancelled REST requests never reach provider and cooldown is isolated per feed',async()=>{
 let calls=0;
 const fetcher=async()=>{calls++;return Response.json([{name:'XAUUSD'}]);};
 const feed=createBiquoteFeed({fetcher}),controller=new AbortController();controller.abort();
 await assert.rejects(feed.active(controller.signal),/Cancelled/);assert.equal(calls,0);
 const blocked=createBiquoteFeed({fetcher:async()=>new Response('',{status:503})});
 await assert.rejects(blocked.active(),e=>e.status===503);
 assert.equal((await feed.active())[0].symbol,'XAUUSD');assert.equal(calls,1);
});

test('shared stream cancellation during pending startup prevents obsolete subscription and cleans up once',async()=>{
 let finishStart,stops=0;const calls=[];
 const connection={on(){},onreconnecting(){},onreconnected(){},onclose(){},start:()=>new Promise(r=>{finishStart=r;}),stop:async()=>{stops++;},invoke:async(...args)=>calls.push(args)};
 class Builder{withUrl(){return this;}withAutomaticReconnect(){return this;}build(){return connection;}}
 const feed=createBiquoteFeed({signalR:{HubConnectionBuilder:Builder}}),ac=new AbortController();
 const pending=feed.subscribe('XAUUSD',{signal:ac.signal,onTick:()=>{}});
 ac.abort();await assert.rejects(pending,/Cancelled/);
 finishStart();await Promise.resolve();await Promise.resolve();
 assert.equal(stops,1);assert.deepEqual(calls,[]);
});
