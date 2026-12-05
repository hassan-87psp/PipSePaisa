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

const deepRows=Array.from({length:1000},(_,i)=>({...rows[0],openTime:i*60000,closeTime:(i+1)*60000-1}));
test('different requested depths do not share a shallow in-flight response or overwrite deeper cache',async()=>{
 const releases=new Map();const counts=[];
 const loader=createSnapshotLoader({feed:{candles(_s,_t,count){counts.push(count);return new Promise(r=>releases.set(count,r));}},metadata:async()=>({})});
 const base={...args,candles:deepRows,resolutions:['5']};
 const shallow=loader.load({...base,minBars:10});
 const deep=loader.load({...base,minBars:900});
 assert.deepEqual(counts,[500,900]);
 releases.get(900)(deepRows.slice(0,900));assert.equal((await deep).history['5'].length,900);
 releases.get(500)(deepRows.slice(0,500));await shallow;
 assert.equal((await loader.load({...base,minBars:900})).history['5'].length,900);
 assert.equal(counts.length,2);loader.dispose();
});
test('aborting one signalled history request does not poison another caller',async()=>{
 const releases=[];const loader=createSnapshotLoader({feed:{candles(_s,_t,_n,signal){return new Promise((resolve,reject)=>{releases.push(resolve);signal?.addEventListener('abort',()=>reject(Error('aborted')),{once:true});});}},metadata:async()=>({})});
 const a=new AbortController(),b=new AbortController(),base={...args,resolutions:['5']};
 const first=loader.load({...base,signal:a.signal});const second=loader.load({...base,signal:b.signal});
 assert.equal(releases.length,2);a.abort();await assert.rejects(first,/aborted/);
 releases[1](rows);assert.equal((await second).history['5'].length,4);loader.dispose();
});
test('same-size unsignalled requests share network work but enforce independent minimum depths',async()=>{
 let release,n=0;const loader=createSnapshotLoader({feed:{candles(){n++;return new Promise(r=>release=r);}},metadata:async()=>({})});
 const base={...args,candles:deepRows,resolutions:['5']};
 const strict=loader.load({...base,minBars:400});const lenient=loader.load({...base,minBars:10});
 assert.equal(n,1);release(deepRows.slice(0,100));
 await assert.rejects(strict,/100 of 400/);assert.equal((await lenient).history['5'].length,100);loader.dispose();
});
