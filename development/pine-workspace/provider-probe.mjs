// Bounded, read-only provider capability probe. No prices retained or printed. No other provider requests.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import '../../advanced-chart-preview/biquote-core.js';
import {registry} from './provider-registry.mjs';
const config=registry.get('biquote').operationalConfig;
const wanted=['XAUUSD','XAGUSD','EURUSD','GBPUSD','USDJPY','AUDUSD','USDCAD','USDCHF','NZDUSD','EURGBP','USDTRY','NAS100','US30','US500','USOIL','BTCUSD','ETHUSD'];
let requests=0;
async function read(path){if(++requests>7)throw Error('Probe budget exceeded');const response=await fetch(config.baseUrl+path,{redirect:'error',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(config.restTimeoutMs)});if([429,503].includes(response.status))throw Error('Provider requested backoff; no retry in this probe');return {status:response.status,quota:response.headers.get('x-ratelimit-limit'),data:await response.json()};}
const active=await read('/api/active');assert.equal(active.status,200);assert.ok(Array.isArray(active.data));
const symbols=new Set(active.data.map(x=>x.name));
const rows=wanted.map(symbol=>({symbol,catalogue: symbols.has(symbol)?'present-active-snapshot':'not-in-active-snapshot',history:'unverified',quote:'unverified'}));
const batch=wanted.filter(x=>symbols.has(x));
if(batch.length){const res=await read('/api/latest?'+new URLSearchParams(batch.map(x=>['symbols',x])));assert.equal(res.status,200);const raw=Array.isArray(res.data)?res.data:res.data?.ticks;if(!Array.isArray(raw))throw Error('Unexpected batch response format');for(const row of rows){const q=raw.find(x=>x.symbol===row.symbol);if(!q)continue;const tick=globalThis.PSPBiquoteCore.normalizeTick(q,row.symbol);assert.ok(tick,'Invalid quote identity/precision/timestamp: '+row.symbol);row.quote='valid';row.marketState=tick.marketState??'unknown';row.timestampSemantics='ISO offset accepted';row.fresh=globalThis.PSPBiquoteCore.isFreshQuote(tick,Date.now());if(row.marketState==='closed')assert.equal(row.fresh,false);}}
for(const symbol of ['XAUUSD','EURUSD','BTCUSD']){const res=await read('/api/'+symbol+'/ohlc?interval=1m&limit=3');if(res.status!==200)continue;assert.equal(res.data.symbol,symbol);assert.equal(res.data.interval,'1m');const bars=globalThis.PSPBiquoteCore.normalizeHistory(res.data.bars,'1m',Date.now());assert.ok(bars.length>0);rows.find(x=>x.symbol===symbol).history='valid';}
const missing=await read('/api/PSPINVALIDSYMBOLXYZ');assert.equal(missing.status,404);
const result={capturedAt:new Date().toISOString(),requests,quotaHeader:active.quota,activeCount:active.data.length,rows,unknownSymbolStatus:missing.status};await writeFile('provider-probe-results.json',JSON.stringify(result,null,2));console.log('PROVIDER PROBE',JSON.stringify(result));
