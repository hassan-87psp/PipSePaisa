// Shared private history service. No HTTP/raw export, no account-specific data.
export function createArchivedFeed({archive,feed={},resolve,clock=Date.now}){
 if(typeof resolve!=='function')throw Error('Exact archive context resolver required');
 const context=(symbol,tf)=>{const c=resolve(symbol,tf);if(!c||c.providerSymbol!==symbol||c.resolution!==tf)throw Error('History context unavailable');return c;};
 const check=signal=>{if(signal?.aborted)throw Error('History cancelled');};
 async function candles(symbol,tf,count=500,signal){
  check(signal);const c=context(symbol,tf),status=await archive.coverage(c),cached=await archive.load(c,count);
  if(cached.length>=count&&!status.stale)return cached;
  try{await archive.synchronize(c,{signal});check(signal);}
  catch(e){check(signal);if(!cached.length||/permission|ineligible/i.test(e.message))throw e;}
  const rows=await archive.load(c,count);if(!rows.length)throw Error('History unavailable');return rows;
 }
 async function older(symbol,tf,before,count=500,signal){check(signal);const c=context(symbol,tf),rows=await archive.load(c,count,{before,includeOpen:false});check(signal);return {rows,exhausted:rows.length<count,coverage:await archive.coverage(c)};}
 return Object.freeze({...feed,candles,older,coverage:(s,t)=>archive.coverage(context(s,t)),historicalOnly:(s,t)=>['W','M'].includes(t),historyVersion:async(s,t)=>(await archive.coverage(context(s,t))).revision});
}
