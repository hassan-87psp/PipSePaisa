import test from 'node:test';
import assert from 'node:assert/strict';
import {createSnapshotLoader} from './snapshot-loader.mjs';
const rows=Array.from({length:4},(_,i)=>({openTime:i*60000,closeTime:(i+1)*60000-1,open:100,high:102,low:99,close:101,volume:1}));
const args={symbol:'TEST',chartResolution:'1',candles:rows,resolutions:['5','60'],minBars:2};
test('snapshot cache avoids redundant requests and rejects missing timeframes or shallow history',async()=>{
 let n=0,clock=0;const loader=createSnapshotLoader({feed:{async candles(){n++;return rows;}},metadata:async()=>({}),now:()=>clock});
 await loader.load(args);await loader.load(args);assert.equal(n,2);
 clock=16000;await loader.load(args);assert.equal(n,4);
 await assert.rejects(loader.load({...args,resolutions:['W']}),/unavailable/);
 await assert.rejects(loader.load({...args,minBars:5}),/Insufficient chart history/);
 await loader.load({...args,symbol:'OTHER'});assert.equal(n,6);loader.dispose();
 await assert.rejects(loader.load(args),/closed/);
});
test('in-flight result cannot publish after chart context changes',async()=>{
 let release,entered;const started=new Promise(r=>entered=r);
 const loader=createSnapshotLoader({feed:{candles(){entered();return new Promise(r=>release=r);}},metadata:async()=>({})});
 const pending=loader.load(args);await started;loader.clear();release(rows);await assert.rejects(pending,/superseded/);
});
