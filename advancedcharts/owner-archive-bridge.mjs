// Owner-session scoped, in-memory historical page cache. No credentials or persistence.
const widths=Object.freeze({'1m':60000,'5m':300000,'15m':900000,'30m':1800000,'1h':3600000,'4h':14400000,'1d':86400000});
const symbols=new Set(['XAUUSD','EURUSD','BTCUSD','ETHUSD','US30','XRPUSD','LTCUSD','SOLUSD','BNBUSD']);
const keys=['symbol','interval','before','limit','open','high','low','close','source'];
const price=x=>typeof x==='number'&&Number.isFinite(x)&&x>0;
export function validateArchiveQuery(q,now=Date.now()){
 if(!q||typeof q!=='object'||Array.isArray(q)||Object.keys(q).length!==keys.length||keys.some(k=>!Object.hasOwn(q,k))||!symbols.has(q.symbol)||!Object.hasOwn(widths,q.interval)||!Number.isSafeInteger(q.before)||q.before<946684800000||q.before>now||q.before%widths[q.interval]!==0||!Number.isInteger(q.limit)||q.limit<1||q.limit>1000||![q.open,q.high,q.low,q.close].every(price)||q.high<Math.max(q.open,q.low,q.close)||q.low>Math.min(q.open,q.high,q.close)||typeof q.source!=='string'||q.source.length<1||q.source.length>120)throw Error('Invalid archive query');
 return Object.freeze(Object.fromEntries(keys.map(k=>[k,q[k]])));
}
function normalizePage(page,q){
 if(page?.compatible===false&&Array.isArray(page.bars)&&page.bars.length===0)return {compatible:false,bars:[]};
 if(page?.compatible!==true||page.provider!=='biquote'||page.symbol!==q.symbol||page.interval!==q.interval||page.continuityGuaranteed!==false||!Array.isArray(page.bars)||page.bars.length>q.limit)throw Error('Incompatible archive response');
 let previous=0;const bars=page.bars.map(b=>{
  const t=Date.parse(b.openTime);
  if(!Number.isSafeInteger(t)||t<=previous||t>=q.before||t%widths[q.interval]!==0||b.source!==q.source||b.isOpen!==false||![b.open,b.high,b.low,b.close].every(price)||b.high<Math.max(b.open,b.low,b.close)||b.low>Math.min(b.open,b.high,b.close)||!(b.tickVolume==null||(Number.isSafeInteger(b.tickVolume)&&b.tickVolume>=0)))throw Error('Invalid historical candle');
  previous=t;return {openTime:new Date(t).toISOString(),open:b.open,high:b.high,low:b.low,close:b.close,tickVolume:b.tickVolume??null,source:b.source,isOpen:false};
 });
 return {compatible:true,bars,provider:'biquote',symbol:q.symbol,interval:q.interval,continuityGuaranteed:false};
}
export function createOwnerArchiveBridge({client,clock=Date.now,maxPages=12,ttl=30000,readCentral=null}){
 if(!client?.rpc||!Number.isInteger(maxPages)||maxPages<1||maxPages>20||!Number.isFinite(ttl)||ttl<0||ttl>60000)throw Error('Invalid cache configuration');
 let active=null,generation=0,scope=null,lastRequestId=0;const cache=new Map();
 function reset(){generation++;active?.controller.abort();active=null;cache.clear();scope=null;lastRequestId=0;}
 async function load({owner,requestId,query,isCurrent,reply}){
  if(typeof owner!=='string'||!owner||!Number.isSafeInteger(requestId)||requestId<1||typeof isCurrent!=='function'||typeof reply!=='function'||!isCurrent())return;
  let q;try{q=validateArchiveQuery(query,clock());}catch{return;}
  if(scope!==owner){reset();scope=owner;}
  if(requestId<=lastRequestId)return;lastRequestId=requestId;
  const g=++generation;active?.controller.abort();const controller=new AbortController();active={controller,g,requestId};
  const current=()=>g===generation&&!controller.signal.aborted&&scope===owner&&isCurrent();
  const key=JSON.stringify(q);
  let result;
  try{
   const saved=cache.get(key);if(saved&&clock()-saved.time<ttl){
    // Authorization must remain server-verified even on a cached page hit.
    let gate=client.rpc('psp_private_chart_access_v1');if(typeof gate?.abortSignal==='function')gate=gate.abortSignal(controller.signal);
    const {data,error}=await gate;if(error||data!==true){cache.clear();throw Error('Access denied');}if(!current())return;
    cache.delete(key);cache.set(key,saved);result=saved.page;
   }
   else{
    cache.delete(key);
    const args={p_symbol:q.symbol,p_interval:q.interval,p_before:q.before,p_limit:q.limit,p_open:q.open,p_high:q.high,p_low:q.low,p_close:q.close,p_source:q.source};
    let central=null;
    if(readCentral){try{central=await readCentral({owner,query:q,isCurrent:current,signal:controller.signal});}catch{if(!current())return;}}
    if(!current())return;
    if(central){result=normalizePage(central,q);}
    else{let call=client.rpc('psp_market_archive_older_v1',args);if(typeof call?.abortSignal==='function')call=call.abortSignal(controller.signal);
    const {data,error}=await call;if(error)throw Error('Archive unavailable');if(!current())return;
    result=normalizePage(data,q);}
    if(result.compatible&&result.bars.length){cache.set(key,{time:clock(),page:result});while(cache.size>maxPages)cache.delete(cache.keys().next().value);}
   }
   if(current())reply({ok:true,value:structuredClone(result)});
  }catch{if(current())reply({ok:false});}
  finally{if(active?.g===g)active=null;}
 }
 function cancel(owner,requestId){if(scope!==owner||!Number.isSafeInteger(requestId)||active?.requestId!==requestId)return false;generation++;active.controller.abort();active=null;return true;}
 return Object.freeze({load,reset,cancel});
}
