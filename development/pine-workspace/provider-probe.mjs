// Bounded, read-only provider capability probe. No prices retained or printed. No other provider requests.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import '../../advanced-chart-preview/biquote-core.js';
import {registry} from './provider-registry.mjs';
const config=registry.get('biquote').operationalConfig;
const wanted=['XAUUSD','XAGUSD','EURUSD','GBPUSD','USDJPY','AUDUSD','USDCAD','USDCHF','NZDUSD','EURGBP','USDTRY','NAS100','US30','US500','USOIL','BTCUSD','ETHUSD'];
let requests=0;
async function read(path){if(++requests>10)throw Error('Probe budget exceeded');const response=await fetch(config.baseUrl+path,{redirect:'error',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(config.restTimeoutMs)});if([429,503].includes(response.status))throw Error('Provider requested backoff; no retry in this probe');return {status:response.status,quota:response.headers.get('x-ratelimit-limit'),data:await response.json()};}
const active=await read('/api/active');assert.equal(active.status,200);assert.ok(Array.isArray(active.data));
const symbols=new Set(active.data.map(x=>x.name));
const catalogue=await read('/api/symbols?quotedWithinDays=7');assert.equal(catalogue.status,200);assert.ok(Array.isArray(catalogue.data),'Unexpected recent catalogue response');const recent=new Set(catalogue.data.map(x=>x.name));
const rows=wanted.map(symbol=>({symbol,catalogue: symbols.has(symbol)?'present-active-snapshot':recent.has(symbol)?'recently-quoted-not-active':'not-in-current-snapshots',history:'unverified',quote:'unverified'}));
const batch=wanted.filter(x=>symbols.has(x));
if(batch.length){const res=await read('/api/latest?'+new URLSearchParams(batch.map(x=>['symbols',x])));assert.equal(res.status,200);const candidates=[res.data,res.data?.ticks,res.data?.quotes,res.data?.data,res.data?.items].filter(x=>x&&typeof x==='object');let raw;for(const candidate of candidates){if(Array.isArray(candidate)&&candidate.every(x=>x&&typeof x.symbol==='string')){raw=candidate;break;}if(!Array.isArray(candidate)){const values=Object.entries(candidate);if(values.length&&values.every(([symbol,q])=>batch.includes(symbol)&&q&&q.symbol===symbol)){raw=values.map(([,q])=>q);break;}}}if(!raw)throw Error('Unexpected batch response format; top-level keys '+Object.keys(res.data||{}).slice(0,20).join(','));assert.ok(raw.length>0,'Empty batch quote response');assert.ok(raw.every(x=>batch.includes(x.symbol)),'Unexpected quote identity');for(const row of rows){const q=raw.find(x=>x.symbol===row.symbol);if(!q)continue;const tick=globalThis.PSPBiquoteCore.normalizeTick(q,row.symbol);assert.ok(tick,'Invalid quote identity/precision/timestamp: '+row.symbol);row.quote='valid';row.marketState=tick.marketState??'unknown';row.timestampSemantics='ISO offset accepted';row.fresh=globalThis.PSPBiquoteCore.isFreshQuote(tick,Date.now());if(row.marketState==='closed')assert.equal(row.fresh,false);}}
// Closed markets may be absent from /api/active or a batch. Verify exact individual endpoints independently.
for(const symbol of ['XAUUSD','EURUSD','BTCUSD']){
 const result=await read('/api/'+symbol+'?allowStale=true'),row=rows.find(x=>x.symbol===symbol);
 row.quoteHttp=result.status;
 if(result.status!==200){row.quote='unavailable';continue;}
 const tick=globalThis.PSPBiquoteCore.normalizeTick(result.data,symbol);assert.ok(tick,'Invalid individual quote identity/precision/timestamp: '+symbol);
 row.quote='valid';row.marketState=tick.marketState??'unknown';row.timestampSemantics='ISO offset accepted';row.fresh=globalThis.PSPBiquoteCore.isFreshQuote(tick,Date.now());if(row.marketState==='closed')assert.equal(row.fresh,false);
}
console.log('PROVIDER QUOTE STATUS',JSON.stringify(rows.map(({symbol,catalogue,quote,quoteHttp,marketState,fresh})=>({symbol,catalogue,quote,quoteHttp,marketState,fresh}))));
for(const symbol of ['XAUUSD','EURUSD','BTCUSD']){const res=await read('/api/'+symbol+'/ohlc?interval=1m&limit=3');if(res.status!==200){rows.find(x=>x.symbol===symbol).history='unavailable-http-'+res.status;continue;}assert.equal(res.data.symbol,symbol);assert.equal(res.data.interval,'1m');const bars=globalThis.PSPBiquoteCore.normalizeHistory(res.data.bars,'1m',Date.now());assert.ok(bars.length>0);rows.find(x=>x.symbol===symbol).history='valid';}
const missing=await read('/api/PSPINVALIDSYMBOLXYZ');assert.equal(missing.status,404);
const result={capturedAt:new Date().toISOString(),requests,quotaHeader:active.quota,activeCount:active.data.length,recentCount:catalogue.data.length,rows,unknownSymbolStatus:missing.status};await writeFile('provider-probe-results.json',JSON.stringify(result,null,2));console.log('PROVIDER PROBE',JSON.stringify(result));

assert.ok(rows.some(x=>x.symbol==='XAUUSD'&&x.quote==='valid'),'Gold quote not verified');assert.ok(rows.some(x=>x.symbol==='EURUSD'&&x.quote==='valid'),'EURUSD quote not verified');assert.ok(rows.filter(x=>['XAUUSD','EURUSD','BTCUSD'].includes(x.symbol)&&x.history==='valid').length===3,'Core historical probe incomplete');
