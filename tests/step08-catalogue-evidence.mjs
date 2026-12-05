import assert from 'node:assert/strict';
import {writeFile,readFile} from 'node:fs/promises';
import vm from 'node:vm';
const ctx=vm.createContext({fetch,AbortController,AbortSignal,URLSearchParams,setTimeout,clearTimeout,console});
vm.runInContext(await readFile('advanced-chart-preview/biquote-core.js','utf8'),ctx);
const core=ctx.PSPBiquoteCore;
const feed=ctx.PSPProviderSelection.createExistingBiquoteRouter({});
const report={startedAt:new Date().toISOString(),priorEvidence:'47551243087',inventory:{},metadata:[],history:[],streaming:[],errors:[]};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let requests=0,next=0,blocked=0;
async function get(path){
 for(let attempt=0;attempt<2;attempt++){
  const slot=Math.max(Date.now(),next,blocked);next=slot+250;await sleep(Math.max(0,slot-Date.now()));
  while(Date.now()<blocked)await sleep(blocked-Date.now());
  requests++;try{
   const response=await fetch('https://biquote.io'+path,{signal:AbortSignal.timeout(12000),redirect:'error'});
   if(response.status===429||response.status===503){blocked=Math.max(blocked,Date.now()+core.retryDelayMs(response.headers.get('retry-after'),response.status,Date.now()));continue;}
   if(!response.ok)return {status:response.status};
   return {status:response.status,data:await response.json()};
  }catch(error){if(attempt===1)return {status:0,error:error.message};}
 }
 return {status:0,error:'Provider cooldown exhausted'};
}
try{
 const start=performance.now();
 const [full,recent,active]=await Promise.all([get('/api/symbols'),get('/api/symbols?quotedWithinDays=7'),get('/api/active')]);
 assert.ok(Array.isArray(full.data)&&Array.isArray(recent.data)&&Array.isArray(active.data),'Provider inventory endpoints must return arrays');
 function inventory(rows){let invalid=0,duplicates=0;const seen=new Map();for(const row of rows){try{const [v]=core.validateCatalogue([row]);if(seen.has(v.symbol))duplicates++;else seen.set(v.symbol,v);}catch{invalid++;}}return {seen,invalid,duplicates};}
 const f=inventory(full.data),r=inventory(recent.data),a=inventory(active.data);
 report.inventory={full:{raw:full.data.length,unique:f.seen.size,invalid:f.invalid,duplicates:f.duplicates},recent:{raw:recent.data.length,unique:r.seen.size,invalid:r.invalid,duplicates:r.duplicates},active:{raw:active.data.length,unique:a.seen.size,invalid:a.invalid,duplicates:a.duplicates},categories:{},loadMs:performance.now()-start};
 const registry=core.createInstrumentCatalogue({load:async()=>[...r.seen.values()].map(row=>({...row,provider:'biquote',providerSymbol:row.symbol,instrument:'BIQUOTE:'+row.symbol,recentlyQuoted:true}))});
 await registry.refresh();
 const entries=registry.search();
 for(const e of entries)report.inventory.categories[e.category]=(report.inventory.categories[e.category]||0)+1;
 report.inventory.recentSymbols=entries.map(e=>({id:e.id,symbol:e.symbol,type:e.type,category:e.category,description:e.description,exchange:e.exchange,source:e.upstreamSource,brokerActive:e.brokerActive,currentlyActive:a.seen.has(e.symbol),baseCurrency:e.baseCurrency,quoteCurrency:e.quoteCurrency,contractType:e.contractType,pricePrecision:e.pricePrecision}));
 const t=performance.now();for(const e of entries)assert.equal(registry.get(e.symbol).id,e.id);report.inventory.lookupMs=performance.now()-t;
 const q=performance.now();assert.ok(registry.search('gold','metals').some(e=>e.symbol==='XAUUSD'));report.inventory.searchMs=performance.now()-q;
 const c=performance.now();registry.search('','forex-crosses');report.inventory.filterMs=performance.now()-c;
 const priority=['XAUUSD','XAGUSD','EURUSD','GBPUSD','USDJPY','AUDUSD','USDCAD','USDCHF','NZDUSD','EURGBP','EURJPY','GBPJPY','EURCHF','EURAUD','GBPAUD','AUDJPY','CADJPY','NZDJPY','USDZAR','USDTRY','USDMXN','USDSGD','USDHKD','USDCNH','USDNOK','USDSEK','USDPLN','NAS100','US100','USTEC','US30','US500','SPX500','WTI','USOIL','XTIUSD','BRENT','UKOIL','XBRUSD','BTCUSD','ETHUSD'];
 for(const symbol of priority){
  if(!registry.get(symbol)){report.metadata.push({symbol,listed:false,fullListed:f.seen.has(symbol)});continue;}
  const metadata=await get('/api/symbols/'+encodeURIComponent(symbol));const data=metadata.data;
  const identity=data?.name===symbol;
  const known={};if(identity)for(const key of ['name','description','type','exchange','source','isActive','digits','pricePrecision','tickSize','minimumIncrement','contractType','contractSize','session','timezone','baseCurrency','quoteCurrency','currency','hasData'])if(Object.hasOwn(data,key))known[key]=data[key];
  report.metadata.push({symbol,listed:true,status:metadata.status,identity,fields:Object.keys(data||{}),known});
 }
 // One representative M1 history check per currently recent eligible instrument, excluding the 15
 // exact symbols already independently verified at c0242d67; never retain provider candles.
 const previous=new Set(['XAUUSD','XAGUSD','EURUSD','GBPUSD','USDJPY','AUDUSD','USDCAD','USDCHF','NZDUSD','BTCUSD','ETHUSD','AUDCAD','AUDCZK','AUS200','ALTEUR_HKN']);
 let prior=null;try{prior=JSON.parse(await readFile('previous-step08/step08-catalogue-evidence.json','utf8'));}catch{}
 const priorRecords=new Map((prior?.inventory?.recentSymbols||[]).map(x=>[x.symbol,x]));
 const priorHistory=new Map((prior?.history||[]).filter(x=>['pass','prior-pass'].includes(x.outcome)).map(x=>[x.symbol,x]));
 const targets=entries.filter(x=>x.brokerActive!==false);
 for(const entry of targets){
  const old=priorRecords.get(entry.symbol),matched=old&&old.id===entry.id&&old.type===entry.type&&old.description===entry.description&&old.source===entry.upstreamSource&&old.exchange===entry.exchange;
  if(matched&&priorHistory.has(entry.symbol)){report.history.push({symbol:entry.symbol,outcome:'prior-pass',resolution:'1',evidence:'47551984831',originalEvidence:priorHistory.get(entry.symbol).evidence??'47551984831'});continue;}
  if(!prior&&previous.has(entry.symbol)){report.history.push({symbol:entry.symbol,outcome:'prior-pass',resolution:'1',evidence:'47551243087'});continue;}
  const res=await get('/api/'+encodeURIComponent(entry.symbol)+'/ohlc?interval=1m&limit=20');
  let outcome='unavailable',bars=0;
  if(res.status===0||res.status>=500||res.status===429)outcome='transport-error';
  else if(Array.isArray(res.data?.bars)&&res.data.bars.length){
   try{assert.equal(res.data.symbol,entry.symbol);assert.equal(res.data.interval,'1m');bars=core.normalizeHistory(res.data.bars,'1m',Date.now()).length;outcome='pass';}catch{outcome='invalid';}
  }
  report.history.push({symbol:entry.symbol,resolution:'1',status:res.status,outcome,bars});
 }
 report.historyCounts=Object.fromEntries(['pass','prior-pass','unavailable','invalid','transport-error'].map(outcome=>[outcome,report.history.filter(x=>x.outcome===outcome).length]));
 registry.dispose();
 assert.equal(r.invalid+r.duplicates,0,'Recent catalogue malformed or duplicate');
 assert.equal(report.historyCounts.invalid,0,'Invalid history found');
 assert.equal(report.historyCounts['transport-error'],0,'Transport failures require follow-up');
 assert.equal(report.history.length,targets.length);
} catch(error){report.errors.push(error.message);throw error;}
finally{await feed.dispose();report.completedAt=new Date().toISOString();report.requests=requests;await writeFile('step08-catalogue-evidence.json',JSON.stringify(report,null,2));console.log('STEP08 FOCUSED INVENTORY',JSON.stringify({...report.inventory,recentSymbols:undefined}));console.log('STEP08 FOCUSED METADATA',JSON.stringify(report.metadata));console.log('STEP08 FOCUSED HISTORY',JSON.stringify(report.historyCounts||{}));console.log('STEP08 FOCUSED REQUESTS',requests);}
