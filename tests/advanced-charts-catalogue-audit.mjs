import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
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
function validBar(b){return typeof b.openTime==='string'&&Number.isFinite(Date.parse(b.openTime))&&[b.open,b.high,b.low,b.close].every(Number.isFinite)&&b.low>0&&b.low<=Math.min(b.open,b.close)&&b.high>=Math.max(b.open,b.close);}
async function worker(){
 while(cursor<tasks.length){const t=tasks[cursor++];
  const result=await get('/api/'+encodeURIComponent(t.symbol)+'/ohlc?interval='+t.interval+'&limit=3');
  const bars=result.data?.bars;let outcome='unavailable';
  if(Array.isArray(bars)&&bars.length){outcome=result.data.symbol===t.symbol&&result.data.interval===t.interval&&bars.every((b,i)=>validBar(b)&&(i===0||Date.parse(b.openTime)>Date.parse(bars[i-1].openTime)))?'pass':'invalid';}
  else if(result.status===0||result.status===429||result.status>=500)outcome='transport-error';
  rows.push({...t,outcome,status:result.status,bars:Array.isArray(bars)?bars.length:0});
  if(rows.length%100===0)console.log('Catalogue progress',rows.length,'/',tasks.length);
 }
}
await Promise.all(Array.from({length:4},worker));
const counts=Object.fromEntries(['pass','unavailable','invalid','transport-error'].map(k=>[k,rows.filter(r=>r.outcome===k).length]));
const report={capturedAt:new Date().toISOString(),activeSymbols:symbols.length,expected:tasks.length,counts,rows};
await writeFile('advanced-charts-catalogue-results.json',JSON.stringify(report,null,2));
console.log('CATALOGUE SUMMARY',JSON.stringify({...report,rows:undefined}));
assert.equal(rows.length,tasks.length);assert.equal(counts.invalid,0,'Malformed history found');assert.equal(counts['transport-error'],0,'Provider/network failures require retry');
if(counts.unavailable)console.log('Coverage limitations: unavailable instrument/timeframe combinations must not be represented as verified.');
