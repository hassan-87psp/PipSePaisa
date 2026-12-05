import test from 'node:test';
import assert from 'node:assert/strict';
import {createOandaFeed,createOandaFixtureFeed} from './oanda-feed.mjs';
const env={OANDA_API_TOKEN:'fixture-only',OANDA_ACCOUNT_ID:'001-001-123-001',OANDA_ENVIRONMENT:'practice',OANDA_REDISTRIBUTION_AUTHORIZED:'true'};
test('fails closed without explicit authorization and credentials',()=>{
 assert.throws(()=>createOandaFeed({env:{}}),/ineligible/);
 assert.throws(()=>createOandaFeed({env:{...env,OANDA_REDISTRIBUTION_AUTHORIZED:'false'}}),/ineligible/);
 assert.throws(()=>createOandaFeed({env,instrument:'OANDA:XAUUSD',fetcher:()=>{throw Error('must not request');}}),/ineligible/);
 assert.throws(()=>createOandaFixtureFeed({env,fetcher:globalThis.fetch}),/fixture only/);
});
test('requests spot gold H4 midpoint candles, not futures or H1',async()=>{
 let requested;
 const feed=createOandaFixtureFeed({env,fetcher:async(url,options)=>{
  requested=url;
  assert.equal(options.headers.Authorization,'Bearer fixture-only');
  return Response.json({instrument:'XAU_USD',granularity:'H4',candles:[{time:'2026-12-04T04:00:00Z',mid:{o:'3650',h:'3655',l:'3649',c:'3652'},volume:100,complete:true}]});
 }});
 const result=await feed.candles('OANDA:XAUUSD','240',100);
 assert.equal(requested.pathname,'/v3/instruments/XAU_USD/candles');
 assert.equal(requested.searchParams.get('granularity'),'H4');
 assert.equal(result.rows[0].close,3652);assert.equal(result.mode,'practice');
 await assert.rejects(feed.candles('GC=F','240'),/Unsupported/);
});
test('handles fragmented pricing stream and heartbeat without emitting stale or crossed quotes',async()=>{
 const lines=[
 {type:'HEARTBEAT',time:'2026-12-04T12:00:00Z'},
 {type:'PRICE',instrument:'XAU_USD',status:'tradeable',time:'2026-12-04T12:00:01Z',bids:[{price:'3650'}],asks:[{price:'3652'}]},
 {type:'PRICE',instrument:'XAU_USD',status:'tradeable',time:'2026-12-04T12:00:00Z',bids:[{price:'3650'}],asks:[{price:'3652'}]},
 {type:'PRICE',instrument:'XAU_USD',status:'tradeable',time:'2026-12-04T12:00:02Z',bids:[{price:'3653'}],asks:[{price:'3652'}]}
 ].map(x=>JSON.stringify(x)).join('\n')+'\n';
 const enc=new TextEncoder();
 const feed=createOandaFixtureFeed({env,fetcher:async(url)=>{
 assert.equal(url.hostname,'stream-fxpractice.oanda.com');
 return new Response(new ReadableStream({start(c){c.enqueue(enc.encode(lines.slice(0,37)));c.enqueue(enc.encode(lines.slice(37)));c.close();}}));
 }});
 const seen=[];
 await assert.rejects(async()=>{for await(const p of feed.prices('OANDA:XAUUSD'))seen.push(p);},/disconnected/);
 assert.equal(seen.length,2);assert.equal(seen[0].type,'heartbeat');assert.equal(seen[1].mid,3651);
});
