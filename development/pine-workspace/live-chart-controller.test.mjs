import test from 'node:test';
import assert from 'node:assert/strict';
import {createLiveChartController} from './live-chart-controller.mjs';
const t=Date.parse('2026-12-04T12:00:00Z');
const bar=(price=3650)=>({openTime:t,closeTime:t+59999,open:price,high:price,low:price,close:price,volume:10,isOpen:true});
function fixture(){
 let clock=t+10000;const subs=[],sets=[],updates=[],statuses=[],quotes=[];
 const feed={candles:async(symbol)=>[bar(symbol==='XAUUSD'?3650:1.08)],subscribe:async(symbol,handlers)=>{const row={symbol,handlers,closed:false};subs.push(row);return async()=>{row.closed=true;};}};
 const chart={setCandles:rows=>sets.push(rows.map(x=>({...x}))),updateCandle:row=>updates.push({...row})};
 const controller=createLiveChartController({feed,chart,now:()=>clock,onStatus:x=>statuses.push(x.state),onQuote:x=>quotes.push(x)});
 const emit=(sub,mid,time=clock)=>sub.handlers.onTick({symbol:sub.symbol,time,mid,bid:mid-.01,ask:mid+.01});
 return {controller,subs,sets,updates,statuses,quotes,emit,advance:n=>clock+=n};
}
test('history, live ticks and gap rollover reach the chart',async()=>{
 const f=fixture();try{
 await f.controller.open('XAUUSD','1');assert.equal(f.sets.at(-1)[0].close,3650);
 f.emit(f.subs[0],3652);assert.equal(f.updates.at(-1).close,3652);assert.equal(f.statuses.at(-1),'live');
 f.advance(60000);f.emit(f.subs[0],3655);assert.equal(f.controller.candles().length,2);assert.equal(f.updates.at(-1).open,3655);
 f.emit(f.subs[0],100,t);assert.equal(f.quotes.length,2);
 }finally{await f.controller.dispose();}
});
test('symbol switch and reconnect clear old stream; late ticks cannot cross symbols',async()=>{
 const f=fixture();try{
 await f.controller.open('XAUUSD','1');const old=f.subs[0];
 await f.controller.open('EURUSD','1');assert.equal(old.closed,true);
 f.emit(old,5000);assert.equal(f.updates.length,0);
 const active=f.subs[1];f.emit(active,1.09);assert.equal(f.updates.at(-1).close,1.09);
 active.handlers.onStatus('reconnecting');assert.equal(f.statuses.at(-1),'reconnecting');
 await active.handlers.onResync();assert.equal(f.statuses.at(-1),'awaiting-tick');f.emit(active,1.10);
 assert.equal(f.controller.candles()[0].close,1.10);
 }finally{await f.controller.dispose();}assert.equal(f.subs[1].closed,true);
});

test('initial streaming failure still loads REST history without claiming live quotes',async()=>{
 const sets=[],statuses=[],quotes=[];
 const controller=createLiveChartController({
  feed:{subscribe:async()=>{throw Error('stream offline');},candles:async()=>[bar()]},
  chart:{setCandles:rows=>sets.push(rows),updateCandle:()=>assert.fail('unexpected tick')},
  onStatus:x=>statuses.push(x.state),onQuote:x=>quotes.push(x),now:()=>t
 });
 try{
  await controller.open('XAUUSD','1');
  assert.equal(controller.candles()[0].close,3650);
  assert.equal(sets.at(-1).length,1);
  assert.equal(statuses.at(-1),'disconnected');
  assert.ok(!statuses.includes('live'));assert.deepEqual(quotes,[]);
 }finally{await controller.dispose();}
});
test('failure of both streaming and REST is explicit and does not fabricate history',async()=>{
 const statuses=[];
 const controller=createLiveChartController({
  feed:{subscribe:async()=>{throw Error('stream offline');},candles:async()=>{throw Error('REST offline');}},
  chart:{setCandles:()=>{},updateCandle:()=>assert.fail('unexpected tick')},onStatus:x=>statuses.push(x.state),now:()=>t
 });
 try{
  await assert.rejects(controller.open('XAUUSD','1'),/REST offline/);
  assert.deepEqual(controller.candles(),[]);assert.equal(statuses.at(-1),'error');
 }finally{await controller.dispose();}
});
test('late REST fallback cannot replace a newer symbol session',async()=>{
 let resolveOld,started;const began=new Promise(r=>{started=r;});const oldHistory=new Promise(r=>{resolveOld=r;});
 const sets=[];
 const controller=createLiveChartController({
  feed:{subscribe:async(symbol)=>{if(symbol==='XAUUSD')throw Error('stream offline');return async()=>{};},candles:async(symbol)=>{if(symbol==='XAUUSD'){started();return oldHistory;}return [bar(1.08)];}},
  chart:{setCandles:rows=>sets.push(rows),updateCandle:()=>{}},now:()=>t
 });
 try{
  const old=controller.open('XAUUSD','1');await began;
  await controller.open('EURUSD','1');resolveOld([bar()]);await old;
  assert.equal(controller.candles()[0].close,1.08);assert.equal(sets.at(-1)[0].close,1.08);
 }finally{resolveOld([bar()]);await controller.dispose();}
});
