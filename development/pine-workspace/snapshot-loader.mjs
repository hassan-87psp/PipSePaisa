// Fetch only explicitly requested, provider-supported histories outside the isolated runtime.
// Do not synthesize missing weekly/monthly data or pass private script source to a provider.
import {validateSnapshotBars} from './snapshot-provider.mjs';
import {aggregateCompleteDaily} from './daily-aggregation.mjs';
const supported=new Set(['1','5','15','30','60','240','D']);
export function createSnapshotLoader({feed,metadata,now=Date.now,ttlMs=15000,allowDerived=false}){
 const cache=new Map(),pending=new Map(),coverageMap=new Map();let generation=0,closed=false;
 function clear(){generation++;cache.clear();pending.clear();coverageMap.clear();}
 async function load({symbol,chartResolution,candles,resolutions,minBars=1,signal}){
  if(closed)throw Error('Snapshot loader closed');
  if(!/^[A-Z0-9._-]{1,32}$/.test(symbol)||!supported.has(chartResolution)&&!(feed.historicalOnly?.(symbol,chartResolution)&&['W','M'].includes(chartResolution))||!Array.isArray(resolutions)||resolutions.length>8||!Number.isInteger(minBars)||minBars<1||minBars>5000)throw Error('Invalid snapshot request');
  const targets=[...new Set(resolutions)].filter(tf=>tf!==chartResolution);
  if(targets.some(tf=>!supported.has(tf)&&!((allowDerived||feed.historicalOnly?.(symbol,tf))&&['W','M'].includes(tf))))throw Error('Requested timeframe history unavailable from provider');
  const base=validateSnapshotBars(candles);if(candles.some(r=>r.provider!==candles[0].provider||r.instrument!==candles[0].instrument||r.contract!==candles[0].contract))throw Error('Incompatible chart history identity');
  if(base.length<minBars)throw Error('Insufficient chart history: '+base.length+' of '+minBars+' bars');
  const epoch=generation,source=candles.find(r=>!r.partial&&r.priceBasis!=='unknown')??candles[0],sourceKey=JSON.stringify([source.provider??null,source.instrument??null,source.contract??null,source.priceBasis??null]);
  const check=()=>{if(closed||epoch!==generation||signal?.aborted)throw Error('Snapshot request superseded');};
  function record(tf,rows,extra={}){const key=symbol+'/'+tf;if(coverageMap.size>=64&&!coverageMap.has(key))coverageMap.delete(coverageMap.keys().next().value);coverageMap.set(key,{available:rows.length,first:rows[0]?.openTime??null,last:rows.at(-1)?.closeTime??null,...extra});}
  record(chartResolution,base);
  async function history(tf){
   check();const key=symbol+'/'+tf+'/'+sourceKey+'/'+(feed.historyVersion?await feed.historyVersion(symbol,tf):'direct');
   check();const hit=cache.get(key);if(hit&&now()-hit.at<ttlMs&&hit.rows.length>=minBars)return hit.rows;
   const count=Math.min(1000,Math.max(500,minBars));
   // Different depths must not share a shallower request. A caller's abort
   // signal must never cancel another caller's independent request.
   const jobKey=key+'/'+count;
   let job=signal?undefined:pending.get(jobKey);
   if(!job){
    job=(async()=>{
     const raw=await feed.candles(symbol,tf,count,signal);if(raw.some(r=>source.provider&&r.provider!==source.provider||source.instrument&&r.instrument!==source.instrument||source.contract&&r.contract!==source.contract||source.priceBasis&&source.priceBasis!=='unknown'&&r.priceBasis!==source.priceBasis||r.resolution!=null&&r.resolution!==tf))throw Error('Incompatible snapshot history identity');const rows=Object.freeze(validateSnapshotBars(raw).map((r,i)=>Object.freeze({...raw[i],...r})));
     check();
     const existing=cache.get(key);
     if(!existing||now()-existing.at>=ttlMs||rows.length>=existing.rows.length){
      if(!cache.has(key)&&cache.size>=32)cache.delete(cache.keys().next().value);
      cache.set(key,{at:now(),rows});
     }
     return rows;
    })();
    if(!signal)pending.set(jobKey,job);
   }
   try{const rows=await job;check();if(rows.length<minBars)throw Error('Insufficient '+tf+' history: '+rows.length+' of '+minBars+' bars (provider request limit '+count+')');return rows;}
   finally{if(!signal&&pending.get(jobKey)===job)pending.delete(jobKey);}
  }
  const historyRows={};
  let symbolInfo,daily=null;
  for(const tf of targets){
   if(['W','M'].includes(tf)&&!feed.historicalOnly?.(symbol,tf)){
    symbolInfo??=await metadata(symbol);check();
    daily??=await history('D');check();
    const result=aggregateCompleteDaily(daily,tf,{symbolInfo,allowDerived,asOf:Math.min(now(),base.at(-1).closeTime+1)});
    record(tf,result.candles,{derived:true,incompletePeriods:result.incomplete.length});
    if(result.candles.length<minBars)throw Error('Insufficient '+tf+' history: '+result.candles.length+' of '+minBars+' complete periods');
    historyRows[tf]=result.candles;
   }else{historyRows[tf]=await history(tf);check();record(tf,historyRows[tf]);}
  }
  symbolInfo??=await metadata(symbol);check();
  return {symbol,chartResolution,history:historyRows,symbolInfo};
 }
 return {load,coverage:(symbol,tf)=>{const value=coverageMap.get(symbol+'/'+tf);return value?{...value}:null;},clear,dispose(){closed=true;clear();}};
}
