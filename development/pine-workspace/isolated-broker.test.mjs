// Real disposable Docker runtime; synthetic inputs only.
import assert from 'node:assert/strict';
import {createIsolatedBroker} from './isolated-broker.mjs';
const candles=Array.from({length:24},(_,i)=>({openTime:1704067200000+i*60000,closeTime:1704067259999+i*60000,open:100+i,high:102+i,low:99+i,close:101+i,volume:100}));
const source='//@version=6\nindicator("SMA",overlay=true)\nplot(ta.sma(close,3),"SMA")';
const broker=createIsolatedBroker({image:'psp-pine-fixture',concurrency:1,maxQueue:2,perAccount:1,timeoutMs:12000});
try{
 await assert.rejects(broker.run('',{source,candles}),/Authenticated/);
 await assert.rejects(broker.run('A',{source:'x'.repeat(262145),candles}),/Invalid Pine source/);
 const a=broker.run('A',{source,candles});await assert.rejects(broker.run('A',{source,candles}),/quota/);
 const cancel=new AbortController();const b=broker.run('B',{source,candles},{signal:cancel.signal});cancel.abort();await assert.rejects(b,/cancelled/);
 assert.equal((await a).find(x=>x.title==='SMA').points.at(-1).value,123);
 await assert.rejects(broker.run('A',{source:'not Pine',candles}),/rejected/);
 assert.equal((await broker.run('B',{source,candles})).find(x=>x.title==='SMA').points.at(-1).value,123);
 const controller=new AbortController();const running=broker.run('A',{source,candles},{signal:controller.signal});controller.abort();await assert.rejects(running,/cancelled/);
 assert.equal((await broker.run('B',{source,candles})).find(x=>x.title==='SMA').points.at(-1).value,123);
 assert.deepEqual(broker.stats(),{active:0,queued:0,accounts:0,closed:false});
 const short=createIsolatedBroker({image:'psp-pine-fixture',timeoutMs:100});
 try{await assert.rejects(short.run('A',{source,candles}),/timeout/);assert.equal(short.stats().active,0);assert.equal(short.stats().accounts,0);}finally{short.dispose();}
 assert.equal((await broker.run('A',{source,candles})).find(x=>x.title==='SMA').points.at(-1).value,123);
 const {execFileSync}=await import('node:child_process');
 assert.equal(execFileSync('docker',['ps','-aq','--filter','label=psp.pine.isolated=true'],{encoding:'utf8'}).trim(),'');
 console.log('PASS real container broker: admission, account quotas, queued/active cancellation, deadline cleanup, invalid source and recovery');
}finally{broker.dispose();}
