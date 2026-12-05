import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import vm from 'node:vm';
const source=await readFile('advanced-chart-preview/preview.js','utf8');
const start=source.indexOf('const {intervals,durations,historyCaps,'),end=source.indexOf('// Controllable chart adapter');
assert.ok(start>=0&&end>start,'Production feed code not found');
const ctx=vm.createContext({fetch,AbortSignal,URLSearchParams,setTimeout,clearTimeout,console});
vm.runInContext(await readFile('advanced-chart-preview/biquote-core.js','utf8'),ctx);
const {normalizeHistory}=vm.runInContext(source.slice(start,end)+'\n;({normalizeHistory})',ctx);
const base='https://biquote.io',intervals=['1m','5m','15m','30m','1h','4h','1d'];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let nextRequest=0,blockedUntil=0;
async function get(path){
 for(let attempt=0;attempt<3;attempt++){
  let slot=Math.max(Date.now(),nextRequest,blockedUntil);nextRequest=slot+250;
  await sleep(Math.max(0,slot-Date.now()));
  while(Date.now()<blockedUntil)await sleep(blockedUntil-Date.now());
  try{
   const res=await fetch(base+path,{signal:AbortSignal.timeout(12000),redirect:'error'});
   if(res.status===429||res.status===503){
    const h=res.headers.get('retry-after'),delay=h&&/^\d+$/.test(h)?Number(h)*1000:h?Date.parse(h)-Date.now():30000;
    blockedUntil=Math.max(blockedUntil,Date.now()+Math.max(1000,Number.isFinite(delay)?delay:30000));continue;
   }
   if(!res.ok)return {status:res.status};
   return {status:res.status,data:await res.json()};
  }catch(e){if(attempt===2)return {status:0,error:e.message};await sleep(1000*2**attempt);}
 }
 return {status:0,error:'Retry exhausted'};
}
const active=await get('/api/active');
assert.ok(Array.isArray(active.data),'Active catalogue unavailable');
const symbols=[...new Set(active.data.map(x=>x.name).filter(x=>typeof x==='string'&&/^[A-Z0-9._-]{1,32}$/.test(x)))].sort();
assert.ok(symbols.length>=6,'Unexpectedly small active catalogue');
const tasks=symbols.flatMap(symbol=>intervals.map(interval=>({symbol,interval})));
const rows=[];let cursor=0;
function classify(result,t){
 const raw=result.data?.bars;
 if(result.status===0||result.status===429||result.status>=500)return {outcome:'transport-error',reason:'provider-request'};
 if(!Array.isArray(raw)||!raw.length)return {outcome:'unavailable',reason:'missing-bars'};
 if(result.data.symbol!==t.symbol||result.data.interval!==t.interval)return {outcome:'invalid',reason:'response-identity',actualSymbol:result.data.symbol,actualInterval:result.data.interval};
 try{
  const normalized=normalizeHistory(raw,t.interval,Date.now());
  return {outcome:'pass',bars:normalized.length,rawBars:raw.length,normalized:normalized.length!==raw.length||raw.some((b,i)=>i>0&&Date.parse(b.openTime)<=Date.parse(raw[i-1].openTime))};
 }catch(e){return {outcome:'invalid',reason:e.message,rawBars:raw.length,exampleKeys:Object.keys(raw[0]||{}),exampleTime:raw[0]?.openTime};}
}
const preflight=await get('/api/XAUUSD/ohlc?interval=1m&limit=20');
const sample=classify(preflight,{symbol:'XAUUSD',interval:'1m'});
console.log('CATALOGUE PREFLIGHT',JSON.stringify(sample));
assert.equal(sample.outcome,'pass','Do not repeat full catalogue scan when core response format is incompatible');
async function worker(){
 while(cursor<tasks.length){const t=tasks[cursor++];
  const result=await get('/api/'+encodeURIComponent(t.symbol)+'/ohlc?interval='+t.interval+'&limit=20');
  rows.push({...t,status:result.status,...classify(result,t)});
  if(rows.length%100===0)console.log('Catalogue progress',rows.length,'/',tasks.length);
 }
}
await Promise.all(Array.from({length:4},worker));
const counts=Object.fromEntries(['pass','unavailable','invalid','transport-error'].map(k=>[k,rows.filter(r=>r.outcome===k).length]));
const report={capturedAt:new Date().toISOString(),activeSymbols:symbols.length,expected:tasks.length,counts,rows};
await writeFile('advanced-charts-catalogue-results.json',JSON.stringify(report,null,2));
console.log('CATALOGUE SUMMARY',JSON.stringify({...report,rows:undefined}));
assert.equal(rows.length,tasks.length);assert.equal(counts.invalid,0,'Malformed history found');assert.equal(counts['transport-error'],0,'Provider/network failures require retry');
assert.equal(counts.unavailable,0,'Some catalogue combinations are unavailable; do not certify full coverage');
