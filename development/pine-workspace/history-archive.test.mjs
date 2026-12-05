import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createFixtureHistoryArchive} from './history-archive.mjs';
const start=Date.UTC(2026,0,1),step=60000;
const row=(i,open=false)=>({openTime:new Date(start+i*step).toISOString(),open:100+i,high:102+i,low:99+i,close:101+i,tickVolume:10,isOpen:open});
test('persistent archive accumulates only closed provider bars, deduplicates, trims, tracks gaps and current candle',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'psp-history-'));let clock=start+10*step,rows=[row(0),row(1),row(3)],calls=0;
 const opts={filename:join(dir,'history.sqlite'),approved:true,retention:4,symbols:['BTCUSD'],now:()=>clock,fetcher:async()=>{calls++;return new Response(JSON.stringify({symbol:'BTCUSD',interval:'1m',bars:rows}));}};
 let db;
 try{
  assert.throws(()=>createFixtureHistoryArchive({...opts,approved:false}),/permission/);
  db=createFixtureHistoryArchive(opts);
  const result=await db.synchronize('BTCUSD','1');assert.equal(result.available,3);assert.equal(result.possibleGaps,1);
  await db.synchronize('BTCUSD','1');assert.equal(calls,1);
  clock=start+11*step;rows=[row(3),row(4),row(5),row(11,true)];
  await db.synchronize('BTCUSD','1');assert.deepEqual(db.load('BTCUSD','1',12).map(x=>x.openTime),[1,3,4,5,11].map(i=>start+i*step));
  assert.equal(db.coverage('BTCUSD','1').available,4);
  await db.close();db=createFixtureHistoryArchive(opts);assert.deepEqual(db.load('BTCUSD','1',12).map(x=>x.openTime),[1,3,4,5].map(i=>start+i*step));
  assert.equal(db.coverage('BTCUSD','1').stale,true);assert.throws(()=>db.load('OTHER','1'),/unavailable/);
  rows=[row(20)];await assert.rejects(db.synchronize('BTCUSD','1'),/Invalid provider/);assert.equal(db.coverage('BTCUSD','1').available,4);
 }finally{await db?.close();rmSync(dir,{recursive:true,force:true});}
});
test('429 cooldown is honored across contexts and no fabricated candles appear',async()=>{
 let clock=start+10*step,calls=0;
 const db=createFixtureHistoryArchive({filename:':memory:',approved:true,symbols:['BTCUSD'],now:()=>clock,fetcher:async()=>{calls++;return new Response('{}',{status:429,headers:{'Retry-After':'60'}});}});
 try{await assert.rejects(db.synchronize('BTCUSD','1'),/cooldown/);await assert.rejects(db.synchronize('BTCUSD','5'),/cooldown/);assert.equal(calls,1);assert.equal(db.coverage('BTCUSD','1').available,0);clock+=60000;await assert.rejects(db.synchronize('BTCUSD','5'),/cooldown/);assert.equal(calls,2);}finally{await db.close();}
});

test('archive rejects timezone-less provider timestamps without storing records',async()=>{
 const db=createFixtureHistoryArchive({filename:':memory:',approved:true,symbols:['BTCUSD'],now:()=>start+10*step,fetcher:async()=>Response.json({symbol:'BTCUSD',interval:'1m',bars:[{...row(0),openTime:'2026-01-01T00:00:00'}]})});
 try{await assert.rejects(db.synchronize('BTCUSD','1'),/Invalid provider candle/);assert.equal(db.coverage('BTCUSD','1').available,0);}finally{await db.close();}
});
