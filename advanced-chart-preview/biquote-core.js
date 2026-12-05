/* Shared Biquote protocol and read-only REST transport. Classic script for opaque-origin sandbox; side-effect import for internal ESM. No credentials or user state. */
(()=>{'use strict';
const intervals=Object.freeze({'1':'1m','5':'5m','15':'15m','30':'30m','60':'1h','240':'4h','D':'1d'});
const durations={'1m':60000,'5m':300000,'15m':900000,'30m':1800000,'1h':3600000,'4h':14400000,'1d':86400000};
const historyCaps=Object.freeze({'1m':300,'5m':288,'15m':192,'30m':192,'1h':168,'4h':180,'1d':500});
function symbolName(symbol){if(typeof symbol!=='string'||! /^[A-Z0-9._-]{1,32}$/.test(symbol))throw new Error('Invalid symbol');return symbol;}
function timeframe(resolution){if(!Object.hasOwn(intervals,resolution))throw new Error('Unsupported timeframe');return intervals[resolution];}
function bar(row,interval){
 const openTime=parseProviderTime(row.openTime),{open,high,low,close}=row;
 const volume=row.tickVolume??row.volume;
 if(!Number.isSafeInteger(openTime)||![open,high,low,close,volume].every(Number.isFinite)||low<=0||low>Math.min(open,close,high)||high<Math.max(open,close,low)||volume<0)throw new Error('Invalid provider candle');
 return {openTime,closeTime:openTime+durations[interval]-1,open,high,low,close,volume,isOpen:row.isOpen===true,volumeType:row.tickVolume!=null?'tick':'unknown',tickVolume:row.tickVolume??null,actualVolume:null,originalOpenTime:row.openTime,source:typeof row.source==='string'?row.source:null};
}
// Provider's timestamp is ISO 8601 UTC; MT5 display field "time" has no timezone.
function parseProviderTime(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i.test(value))return NaN;
 return Date.parse(value);
}
function normalizeTick(row,symbol){
 if(!row||row.symbol!==symbol)return null;
 const {bid,ask}=row,timestamp=parseProviderTime(row.timestamp);
 const time=row.lastQuoteAt==null?timestamp:parseProviderTime(row.lastQuoteAt);
 if(![bid,ask,timestamp,time].every(Number.isFinite)||bid<=0||ask<bid)return null;
 const quoteAgeSeconds=typeof row.quoteAgeSeconds==='number'&&Number.isFinite(row.quoteAgeSeconds)&&row.quoteAgeSeconds>=0?row.quoteAgeSeconds:null;
 const marketState=typeof row.marketState==='string'?row.marketState.toLowerCase():null;
 return {symbol,time,bid,ask,mid:bid+(ask-bid)/2,originalTimestamp:row.lastQuoteAt??row.timestamp,providerTimestamp:row.timestamp,timestampProvenance:row.lastQuoteAt==null?'provider-timestamp':'last-quote-at',reportedLast:Number.isFinite(row.last)&&row.last>0?row.last:null,source:typeof row.source==='string'?row.source:null,assetType:typeof row.type==='string'?row.type:null,stale:row.stale===true,marketState,quoteAgeSeconds};
}
function isFreshQuote(q,now,maxAgeMs=15000){
 return Number.isFinite(q.time)&&q.time<=now+10000&&now-q.time<=maxAgeMs&&!q.stale&&(q.marketState===null||q.marketState==='open')&&(q.quoteAgeSeconds===null||q.quoteAgeSeconds*1000<=maxAgeMs);
}
// Provider history is a rolling window. Closed bars take precedence over open duplicates.
function normalizeHistory(raw,interval,now){
 const unique=new Map();let rejected=0,duplicates=0;
 for(const row of raw){
  try{
   const c=bar(row,interval);
   if(c.openTime>now+10000)throw new Error('Future candle');
   const prior=unique.get(c.openTime);if(prior)duplicates++;
   if(!prior||(prior.isOpen&&!c.isOpen)||(prior.isOpen===c.isOpen&&c.volume>=prior.volume))unique.set(c.openTime,c);
  }catch(e){rejected++;}
 }
 if(!unique.size||rejected>Math.max(2,raw.length*0.05))throw new Error('Invalid provider OHLC response');
 const rows=[...unique.values()].sort((a,b)=>a.openTime-b.openTime);Object.defineProperty(rows,'quality',{value:Object.freeze({rawCount:raw.length,rejected,duplicates}),enumerable:false});return rows;
}
// Mid-price candle aggregation, no synthetic bars across gaps.
// Midpoint candles use only genuine accepted quotes. Provider-reported volume stays separate.
function applyTick(previous,tick,resolution){
 const width=durations[timeframe(resolution)],openTime=Math.floor(tick.time/width)*width;
 if(!Number.isSafeInteger(tick.time)||!Number.isFinite(tick.mid)||tick.mid<=0||tick.priceBasis!=null&&tick.priceBasis!=='midpoint-derived'||tick.stale||tick.marketState!=null&&tick.marketState!=='open'&&tick.marketState!=='tradeable')return previous;
 if(previous&&(openTime<previous.openTime||openTime===previous.openTime&&!previous.isOpen||previous.provider&&tick.provider&&previous.provider!==tick.provider||previous.instrument&&tick.instrument&&previous.instrument!==tick.instrument||previous.providerSymbol&&tick.providerSymbol&&previous.providerSymbol!==tick.providerSymbol||previous.resolution&&previous.resolution!==resolution||previous.priceBasis&&!['provider-ohlc','midpoint-derived','unknown'].includes(previous.priceBasis)))return previous;
 const identity=tick.provider?{provider:tick.provider,instrument:tick.instrument,providerSymbol:tick.providerSymbol,symbol:tick.symbol,resolution,timeframe:globalThis.PSPMarketData.TF[resolution],priceBasis:'midpoint-derived',volumeType:'local-observation',tickVolume:null,actualVolume:null,aggregationProvenance:'local-midpoint-observations',completion:'open'}:{};
 if(!previous||openTime>previous.openTime)return {openTime,closeTime:openTime+width-1,open:tick.mid,high:tick.mid,low:tick.mid,close:tick.mid,volume:1,localObservationCount:1,isOpen:true,partial:true,...identity};
 const localObservationCount=(previous.localObservationCount??0)+1;
 const mixed=previous.priceBasis==='provider-ohlc'||previous.aggregationProvenance==='provider-bar-with-local-midpoint-updates';
 // For a provider history seed, volume remains provider-reported (not incremented).
 // Preserve both provenance and locally observed counts; never call these executed volume.
 return {...previous,high:Math.max(previous.high,tick.mid),low:Math.min(previous.low,tick.mid),close:tick.mid,volume:localObservationCount,localObservationCount,...(mixed?{providerReportedVolume:previous.providerReportedVolume??previous.volume,providerReportedVolumeType:previous.providerReportedVolumeType??previous.volumeType??'unknown',providerReportedTickVolume:previous.providerReportedTickVolume??previous.tickVolume??null,providerReportedActualVolume:previous.providerReportedActualVolume??previous.actualVolume??null}:{}),isOpen:true,partial:true,...(tick.provider?{priceBasis:mixed?'unknown':'midpoint-derived',volumeType:'local-observation',tickVolume:null,actualVolume:null,aggregationProvenance:mixed?'provider-bar-with-local-midpoint-updates':'local-midpoint-observations',completion:'open'}:{})};
}
// Each chart/session owns this bounded state. No timers, network, persistence or script execution.
function createIncrementalEngine({symbol,resolution,limit=historyCaps[timeframe(resolution)]}={}){
 symbolName(symbol);const width=durations[timeframe(resolution)];if(!Number.isSafeInteger(limit)||limit<1||limit>1000)throw Error('Invalid candle limit');
 let rows=[],provider=null,instrument=null,providerSymbol=null,lastTick=-Infinity,lastProviderOpen=null,lastSequence=null,disposed=false;
 const counts={accepted:0,rejected:0,older:0,closed:0,duplicate:0,rollovers:0,corrections:0};let lastFingerprint=null;
 function replace(incoming,{preserveOrder=false}={}){
  if(disposed)throw Error('Disposed candle engine');
  if(!Array.isArray(incoming)||incoming.length>5000)throw Error('Invalid history');
  const next=incoming.slice(-limit);
  let prior=-Infinity;const first=next[0];
  for(const r of next){if(!Number.isSafeInteger(r.openTime)||r.openTime%width!==0||r.openTime<=prior||r.closeTime!=null&&r.closeTime!==r.openTime+width-1||![r.open,r.high,r.low,r.close].every(Number.isFinite)||r.low>Math.min(r.open,r.close)||r.high<Math.max(r.open,r.close,r.low)||r.provider!==first.provider||r.instrument!==first.instrument||r.providerSymbol!==first.providerSymbol||r.symbol!=null&&r.symbol!==symbol||r.resolution!=null&&r.resolution!==resolution)throw Error('Invalid candle history');prior=r.openTime;}
  rows=next;provider=first?.provider??null;instrument=first?.instrument??null;providerSymbol=first?.providerSymbol??null;lastProviderOpen=null;for(const r of rows)if(!r.partial)lastProviderOpen=r.openTime;
  if(!preserveOrder){lastTick=-Infinity;lastSequence=null;lastFingerprint=null;}return rows;
 }
 function ingest(q,{transport='stream'}={}){
  if(disposed||!q||q.symbol!==symbol||provider&&q.provider!==provider||instrument&&q.instrument!==instrument||providerSymbol&&q.providerSymbol!==providerSymbol||!Number.isSafeInteger(q.time)||!Number.isFinite(q.mid)||q.mid<=0||q.priceBasis!=null&&q.priceBasis!=='midpoint-derived'||q.stale||q.marketState!=null&&!['open','tradeable'].includes(q.marketState)){counts.rejected++;return null;}
  const bucket=Math.floor(q.time/width)*width,prior=rows.at(-1);
  if(q.time<lastTick||typeof q.sequence==='number'&&typeof lastSequence==='number'&&q.sequence<lastSequence){counts.older++;return null;}
  // Adapter owns stream deduplication. Only suppress identical unsequenced REST/stream echoes here;
  // distinct explicit sequence IDs and same-price events remain valid.
  const echo=lastFingerprint&&q.sequence==null&&lastFingerprint.sequence==null&&q.time===lastFingerprint.time&&q.mid===lastFingerprint.mid&&q.bid===lastFingerprint.bid&&q.ask===lastFingerprint.ask&&(transport==='rest'||lastFingerprint.transport==='rest');
  if(echo||q.sequence!=null&&q.sequence===lastSequence){counts.duplicate++;return null;}
  if(prior&&(bucket<prior.openTime||bucket===prior.openTime&&!prior.isOpen)){counts.closed++;return null;}
  const next=applyTick(prior,q,resolution);if(!next||next===prior){counts.rejected++;return null;}
  provider=provider??q.provider??null;instrument=instrument??q.instrument??null;providerSymbol=providerSymbol??q.providerSymbol??null;lastTick=q.time;lastSequence=q.sequence??null;lastFingerprint={time:q.time,mid:q.mid,bid:q.bid,ask:q.ask,sequence:q.sequence,transport};
  if(prior&&bucket===prior.openTime)rows[rows.length-1]=next;
  else{if(prior?.isOpen)rows[rows.length-1]={...prior,isOpen:false,completion:'closed'};rows.push(next);if(rows.length>limit)rows.shift();counts.rollovers++;}
  counts.accepted++;return next;
 }
 function gap(quoteTime){return rows.length>0&&(lastProviderOpen===null||Math.floor(quoteTime/width)*width-lastProviderOpen>width);}
 function dispose(){disposed=true;rows=[];lastFingerprint=null;}
 return Object.freeze({replace,ingest,gap,rows:()=>rows,counts:()=>({...counts}),dispose});
}


function reconcileHistory(previous,incoming,resolution,limit=historyCaps[timeframe(resolution)]){
 const source=previous[0];if(source&&incoming.some(r=>r.provider!==source.provider||r.instrument!==source.instrument||r.providerSymbol!==source.providerSymbol))throw Error('Incompatible history source');
 const byTime=new Map(previous.map(c=>[c.openTime,c]));
 for(const row of incoming){
  const local=byTime.get(row.openTime);
  if(local?.providerClosed)continue;
  if(!local||!row.isOpen){byTime.set(row.openTime,local&&!row.isOpen&&!local.isOpen&&['open','high','low','close'].some(k=>local[k]!==row[k])?{...row,correctionProvenance:'provider-history-revision'}:row);continue;}
  if(!local.isOpen){continue;}
  if(local.partial){
   byTime.set(row.openTime,{...row,high:Math.max(row.high,local.high),low:Math.min(row.low,local.low),close:local.close,volume:local.localObservationCount??0,localObservationCount:local.localObservationCount??0,providerReportedVolume:row.volume,providerReportedVolumeType:row.volumeType??'unknown',providerReportedTickVolume:row.tickVolume??null,providerReportedActualVolume:row.actualVolume??null,partial:true,priceBasis:'unknown',volumeType:'local-observation',tickVolume:null,actualVolume:null,aggregationProvenance:'provider-bar-with-local-midpoint-updates'});
  }else{byTime.set(row.openTime,row);}
 }
 return [...byTime.values()].sort((a,b)=>a.openTime-b.openTime).slice(-limit);
}
// Apply completed provider bars without erasing newer live ticks or fabricating missing windows.
function reconcileClosedCandle(previous,row,resolution){
 const width=durations[timeframe(resolution)];
 if(!row.providerClosed||row.isOpen||row.closeTime!==row.openTime+width-1||previous[0]&&(row.provider!==previous[0].provider||row.instrument!==previous[0].instrument||row.providerSymbol!==previous[0].providerSymbol))return previous;
 const byTime=new Map(previous.map(c=>[c.openTime,c]));
 const prior=byTime.get(row.openTime);if(prior?.providerClosed&&['open','high','low','close','volume'].every(k=>prior[k]===row[k]))return previous;byTime.set(row.openTime,prior&&!prior.isOpen&&['open','high','low','close'].some(k=>prior[k]!==row[k])?{...row,correctionProvenance:'provider-closed-candle-revision'}:row);
 return [...byTime.values()].sort((a,b)=>a.openTime-b.openTime).slice(-historyCaps[timeframe(resolution)]);
}

function retryDelayMs(header,status,now){
 const fallback=status===429?60000:10000;
 if(header==null||String(header).trim()==='')return fallback;
 const raw=String(header).trim();
 const delay=/^\d+(?:\.\d+)?$/.test(raw)?Number(raw)*1000:Date.parse(raw)-now;
 return Number.isFinite(delay)?Math.max(1000,delay):fallback;
}
function restError(status,retryAt,message){
 const e=new Error(message||'Biquote request failed: '+status);e.status=status;e.retryAt=retryAt;return e;
}

// Provider-qualified identities; listing is not a quote, stream, session or contract verification.
const catalogueMajors=new Set(['EURUSD','GBPUSD','USDJPY','AUDUSD','USDCAD','USDCHF','NZDUSD']);
const catalogueCurrencies=new Set(['USD','EUR','GBP','JPY','AUD','CAD','CHF','NZD']);
function catalogueCategory(symbol,type){
 const t=type.trim().toLowerCase().replace(/[^a-z]/g,'');
 if(['metal','metals','preciousmetal','preciousmetals'].includes(t)||['commodity','commodities','forex','fx'].includes(t)&&/^(XAU|XAG|XPT|XPD)[A-Z]{3}$/.test(symbol))return 'metals';
 if(['forex','fx','currency','currencies','forexmajor','forexminors','forexminor','forexmajors','forexcross','forexexotic'].includes(t)){
  if(/^(XAU|XAG|XPT|XPD)[A-Z]{3}$/.test(symbol))return 'metals';
  if(catalogueMajors.has(symbol))return 'forex-majors';
  if(/^[A-Z]{6}$/.test(symbol)&&catalogueCurrencies.has(symbol.slice(0,3))&&catalogueCurrencies.has(symbol.slice(3)))return 'forex-crosses';
  return /^[A-Z]{6}$/.test(symbol)?'forex-exotics':'other';
 }
 if(['index','indices','indexes','stockindex','stockindices'].includes(t))return 'indices';
 if(['commodity','commodities','energy','energies','oil'].includes(t))return 'commodities';
 if(['crypto','cryptocurrency','cryptocurrencies','cryptos'].includes(t))return 'crypto';
 return 'other';
}
// Display-only scale inferred from actual numeric observations, never a broker tick-size claim.
function observedDisplayPrecision(values,minimum=2){
 if(!Number.isInteger(minimum)||minimum<0||minimum>12)throw Error('Invalid display precision');
 let digits=minimum;
 for(const value of values){
  if(!Number.isFinite(value)||value<=0)continue;
  const [mantissa,exponent='0']=Number(value.toPrecision(14)).toString().split('e');
  digits=Math.max(digits,Math.min(12,Math.max(0,(mantissa.split('.')[1]||'').length-Number(exponent))));
 }
 return digits;
}
function validateCatalogue(raw){
 if(!Array.isArray(raw)||!raw.length||raw.length>4096)throw Error('Invalid symbol catalogue');
 const seen=new Set();
 return raw.map(row=>{
  if(!row||typeof row.name!=='string'||! /^[A-Z0-9._-]{1,32}$/.test(row.name)||seen.has(row.name)||row.type!=null&&typeof row.type!=='string'||row.description!=null&&typeof row.description!=='string')throw Error('Invalid or duplicate catalogue record');
  seen.add(row.name);
  return {symbol:row.name,description:(row.description||row.name).slice(0,240),type:(row.type||'').slice(0,80),exchange:typeof row.exchange==='string'?row.exchange.slice(0,100):null,upstreamSource:typeof row.source==='string'?row.source.slice(0,100):null,brokerActive:typeof row.isActive==='boolean'?row.isActive:null};
 });
}
function normalizeInstrumentMetadata(raw,symbol){
 symbolName(symbol);
 if(!raw||raw.name!==symbol||typeof raw.type!=='string'||typeof raw.description!=='string')throw Error('Invalid instrument metadata identity');
 const positive=v=>typeof v==='number'&&Number.isFinite(v)&&v>0?v:null;
 const str=v=>typeof v==='string'&&v.trim()?v.slice(0,240):null;
 return Object.freeze({symbol,provider:'biquote',providerSymbol:symbol,instrument:'BIQUOTE:'+symbol,type:raw.type,description:raw.description,upstreamSource:str(raw.source),exchange:str(raw.exchange),pricePrecision:Number.isInteger(raw.digits)&&raw.digits>=0&&raw.digits<=12?raw.digits:null,minimumIncrement:positive(raw.tickSize),reportedContractSize:positive(raw.contractSize),reportedCurrency:str(raw.currency),brokerActive:typeof raw.isActive==='boolean'?raw.isActive:null,providerHasData:typeof raw.hasData==='boolean'?raw.hasData:null,contractType:null});
}
function createInstrumentCatalogue({load,loadMetadata,clock=Date.now,minimumRefreshMs=60000}={}){
 if(typeof load!=='function'||!Number.isFinite(minimumRefreshMs)||minimumRefreshMs<1000)throw Error('Invalid catalogue loader');
 let entries=new Map(),verifiedAt=null,attemptedAt=null,inflight=null,disposed=false,abort=null,removed=new Set(),lastFailure=false;const detailScope=new AbortController();
 function get(symbol){return entries.get(symbol)??null;}
 function snapshot(){return {verifiedAt,listed:entries.size,removed:[...removed]};}
 const searchKey=s=>String(s).toUpperCase().replace(/[\s/._-]/g,'');
 function search(query='',category='all'){
  const key=searchKey(String(query).slice(0,160));
  return [...entries.values()].filter(x=>(category==='all'||x.category===category)&&(!key||searchKey(x.symbol).includes(key)||searchKey(x.description).includes(key))).sort((a,b)=>a.symbol.localeCompare(b.symbol));
 }
 async function refresh(){
  if(disposed)throw Error('Catalogue disposed');
  if(inflight)return inflight;
  if(attemptedAt!==null&&clock()-attemptedAt<minimumRefreshMs){if(verifiedAt===null||lastFailure)throw Error('Catalogue refresh cooldown');return snapshot();}
  attemptedAt=clock();abort=new AbortController();
  const signal=abort.signal;
  inflight=(async()=>{
   const rows=await load(signal);
   if(disposed||signal.aborted)throw Error('Catalogue cancelled');
   if(!Array.isArray(rows)||!rows.length||rows.length>4096)throw Error('Invalid catalogue');
   const next=new Map(),at=clock();
   for(const row of rows){
    if(!row||typeof row.symbol!=='string'||! /^[A-Z0-9._-]{1,32}$/.test(row.symbol)||next.has(row.symbol)||row.provider!=='biquote'||row.providerSymbol!==row.symbol||row.instrument!=='BIQUOTE:'+row.symbol||typeof row.type!=='string'||typeof row.description!=='string')throw Error('Invalid catalogue identity');
    const category=catalogueCategory(row.symbol,row.type),currencyPair=/^[A-Z]{6}$/.test(row.symbol)&&(category.startsWith('forex-')||category==='metals');
    const base=currencyPair?row.symbol.slice(0,3):null,quote=currencyPair?row.symbol.slice(3):null;
    next.set(row.symbol,Object.freeze({id:row.instrument,symbol:row.symbol,provider:row.provider,providerSymbol:row.providerSymbol,description:row.description,type:row.type,category,listed:true,verifiedAt:at,exchange:row.exchange??null,upstreamSource:row.upstreamSource??null,brokerActive:row.brokerActive??null,recentlyQuoted:row.recentlyQuoted===true?true:null,baseCurrency:base,quoteCurrency:quote,pipConvention:(category==='forex-majors'||category==='forex-crosses')&&quote?(quote==='JPY'?0.01:0.0001):null,priceBasis:'midpoint-derived',historyPriceBasis:'provider-ohlc',contractType:null,pricePrecision:null,minimumIncrement:null,session:null,timezone:null,quoteAvailable:null,streamingAvailable:null,historicalAvailable:null}));
   }
   removed=new Set([...entries.keys()].filter(k=>!next.has(k)));entries=next;verifiedAt=at;return snapshot();
  })();
  try{const result=await inflight;lastFailure=false;return result;}catch(e){lastFailure=true;throw e;}finally{inflight=null;abort=null;}
 }
 async function enrich(symbol,signal){
  if(disposed||signal?.aborted)throw Error('Catalogue cancelled');
  const entry=get(symbol);if(!entry||entry.brokerActive===false||typeof loadMetadata!=='function')throw Error('Metadata unavailable');
  if(entry.metadataVerifiedAt!=null&&clock()-entry.metadataVerifiedAt<600000)return entry;
  const combined=AbortSignal.any([detailScope.signal,...(signal?[signal]:[])]);
  const detail=await loadMetadata(symbol,combined);
  if(disposed||combined.aborted||get(symbol)!==entry)throw Error('Obsolete instrument metadata');
  if(!detail||detail.provider!=='biquote'||detail.providerSymbol!==symbol||detail.instrument!==entry.id||detail.type!==entry.type||entry.upstreamSource&&detail.upstreamSource!==entry.upstreamSource)throw Error('Instrument metadata mismatch');
  if(detail.pricePrecision!=null&&(!Number.isInteger(detail.pricePrecision)||detail.pricePrecision<0||detail.pricePrecision>12)||detail.minimumIncrement!=null&&(!Number.isFinite(detail.minimumIncrement)||detail.minimumIncrement<=0))throw Error('Invalid instrument metadata');
  const merged=Object.freeze({...entry,catalogueExchange:entry.exchange,exchange:detail.exchange??entry.exchange,pricePrecision:detail.pricePrecision,minimumIncrement:detail.minimumIncrement,reportedContractSize:detail.reportedContractSize,reportedCurrency:detail.reportedCurrency,providerHasData:detail.providerHasData,metadataVerifiedAt:clock(),metadataSource:'biquote-symbol-detail',contractType:null});
  entries.set(symbol,merged);return merged;
 }
 function dispose(){disposed=true;abort?.abort();detailScope.abort();entries.clear();removed.clear();}
 return Object.freeze({refresh,get,search,snapshot,enrich,dispose});
}

function createBiquoteRest({fetcher=fetch,clock=Date.now}={}){
 const base='https://biquote.io';
 let blockedUntil=0,blockedStatus=0;
 async function json(path,signal){
  if(signal?.aborted)throw new Error('Cancelled');
  if(clock()<blockedUntil)throw restError(blockedStatus,blockedUntil,'Provider REST cooldown');
  const deadline=AbortSignal.timeout(10000);
  const res=await fetcher(base+path,{signal:signal?AbortSignal.any([signal,deadline]):deadline,credentials:'omit',cache:'no-store',redirect:'error'});
  if(signal?.aborted)throw new Error('Cancelled');
  if(!res.ok){
   if(res.status===429||res.status===503){blockedStatus=res.status;blockedUntil=Math.max(blockedUntil,clock()+retryDelayMs(res.headers?.get('Retry-After'),res.status,clock()));throw restError(res.status,blockedUntil);}
   throw restError(res.status,0);
  }
  const data=await res.json();if(signal?.aborted)throw new Error('Cancelled');return data;
 }
 async function latest(symbol,signal,{allowStale=false}={}){symbolName(symbol);const tick=normalizeTick(await json('/api/'+encodeURIComponent(symbol)+(allowStale?'?allowStale=true':''),signal),symbol);if(!tick)throw new Error('Invalid latest tick');return tick;}
 async function active(signal,{recent=false}={}){
  const rows=await json(recent?'/api/symbols?quotedWithinDays=7':'/api/active',signal);
  return validateCatalogue(rows).map(row=>({...row,recentlyQuoted:recent?true:null}));
 }
 async function metadata(symbol,signal){symbolName(symbol);return normalizeInstrumentMetadata(await json('/api/symbols/'+encodeURIComponent(symbol),signal),symbol);}
 async function candles(symbol,resolution,count=500,signal){
  symbolName(symbol);const interval=timeframe(resolution);
  if(!Number.isInteger(count)||count<1||count>1000)throw new Error('Invalid candle count');
  const data=await json('/api/'+encodeURIComponent(symbol)+'/ohlc?'+new URLSearchParams({interval,limit:String(Math.min(count,historyCaps[interval]))}),signal);
  if(data.symbol!==symbol||data.interval!==interval||!Array.isArray(data.bars))throw new Error('Unexpected history response');
  return normalizeHistory(data.bars,interval,Date.now());
 }
 return {active,candles,latest,metadata,restBlockedUntil:()=>blockedUntil};
}

// Common bounded transport. Connection ownership and retry scheduling remain with the caller.
function createBiquoteStream({signalR,clock=Date.now,automaticReconnect=false}={}){
 return async function subscribe(symbol,{resolution,onTick,onCandle=()=>{},onStatus=()=>{},onResync=()=>{},onDiagnostic=()=>{},signal}){
  symbolName(symbol);if(!signalR)throw Error('SignalR client unavailable');
  const desired=new Set(resolution==null?[]:[timeframe(resolution)]),installed=new Set();let ready=false,revision=0,changes=Promise.resolve();
  let builder=new signalR.HubConnectionBuilder().withUrl('https://biquote.io/hubs/tick',{withCredentials:false,timeout:8000});
  if(automaticReconnect)builder=builder.withAutomaticReconnect([0,2000,10000,30000]);
  const connection=builder.build();connection.serverTimeoutInMilliseconds=30000;
  let closed=false,last=-Infinity,timer,stopPromise,rejectAbort;
  function stop(){
   if(stopPromise)return stopPromise;
   closed=true;ready=false;revision++;desired.clear();installed.clear();clearTimeout(timer);signal?.removeEventListener('abort',abort);
   stopPromise=Promise.resolve().then(()=>connection.stop()).catch(()=>{});return stopPromise;
  }
  function abort(){rejectAbort?.(Error('Cancelled'));void stop();}
  // Documented same-hub candle subscriptions. Serial reconciliation, not a new socket.
  function reconcileCandles(){
   const work=async()=>{const generation=revision;if(closed||!ready)return;
    for(const interval of [...installed]){if(desired.has(interval))continue;await connection.invoke('UnsubscribeCandles',[symbol],interval);if(closed||!ready||revision!==generation)return;installed.delete(interval);}
    for(const interval of desired){if(installed.has(interval))continue;await connection.invoke('SubscribeCandles',[symbol],interval);if(closed||!ready||revision!==generation)return;installed.add(interval);}
   };
   changes=changes.then(work,work);return changes.catch(()=>{if(!closed)onStatus('candle-unavailable');});
  }
  stop.setResolutions=async resolutions=>{if(closed)throw Error('Cancelled');if(!Array.isArray(resolutions)||resolutions.length>7)throw Error('Invalid candle subscriptions');const next=new Set(resolutions.map(timeframe));desired.clear();for(const x of next)desired.add(x);await reconcileCandles();};
  connection.on('ReceiveTick',raw=>{if(closed)return;const tick=normalizeTick(raw,symbol);if(!tick){onDiagnostic('invalid');return;}if(tick.time<last){onDiagnostic('outOfOrder');return;}last=tick.time;onTick(tick);});
  connection.on('ReceiveCandle',raw=>{
   if(closed||raw?.symbol!==symbol||!desired.has(raw.interval))return;
   try{const c=bar(raw,raw.interval);if(c.closeTime>clock()+10000)return;const resolution=Object.keys(intervals).find(k=>intervals[k]===raw.interval);onCandle({...c,resolution,isOpen:false,providerClosed:true});}catch{/* Malformed provider events are ignored. */}
  });
  if(automaticReconnect){
   connection.onreconnecting(()=>{if(!closed){ready=false;revision++;installed.clear();onStatus('reconnecting');}});
   connection.onreconnected(async()=>{
    if(closed)return;
    try{await connection.invoke('Subscribe',[symbol]);if(closed)return;ready=true;installed.clear();await reconcileCandles();await onResync();if(!closed)onStatus('connected');}
    catch{if(!closed)onStatus('error');}
   });
  }
  connection.onclose(()=>{ready=false;revision++;installed.clear();if(!closed)onStatus('disconnected');});
  try{
   if(signal?.aborted)throw Error('Cancelled');
   const cancelled=new Promise((_,reject)=>{rejectAbort=reject;});
   signal?.addEventListener('abort',abort,{once:true});
   const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Streaming timeout')),9000);});
   const startup=(async()=>{await connection.start();if(closed)throw Error('Cancelled');await connection.invoke('Subscribe',[symbol]);})();
   await Promise.race([startup,deadline,cancelled]);
   clearTimeout(timer);rejectAbort=null;if(closed)throw Error('Cancelled');ready=true;onStatus('connected');await reconcileCandles();
  }catch(e){rejectAbort=null;await stop();throw e;}
  return stop;
 };
}

Object.defineProperty(globalThis,'PSPBiquoteCore',{value:Object.freeze({intervals,durations,historyCaps,symbolName,timeframe,bar,parseProviderTime,normalizeTick,isFreshQuote,normalizeHistory,applyTick,createIncrementalEngine,reconcileHistory,reconcileClosedCandle,retryDelayMs,observedDisplayPrecision,validateCatalogue,normalizeInstrumentMetadata,createInstrumentCatalogue,catalogueCategory,createBiquoteRest,createBiquoteStream}),configurable:false,writable:false});
})();

/* Common market-data protocol and adapter lifecycle. No private keys, new provider endpoints or activation switches. */
(()=>{'use strict';
const TF=Object.freeze({'1':'M1','5':'M5','15':'M15','30':'M30','60':'H1','240':'H4','D':'D1','W':'W1','M':'MN1'});
const WIDTH=Object.freeze({M1:60000,M5:300000,M15:900000,M30:1800000,H1:3600000,H4:14400000,D1:86400000});
const STATES=Object.freeze(['disabled','disconnected','connecting','connected','reconnecting','degraded','rate-limited','authentication-required','unavailable','disposed']);
const transitions=Object.freeze({disabled:['disposed'],disconnected:['connecting','degraded','rate-limited','authentication-required','unavailable','disposed'],connecting:['connected','disconnected','degraded','rate-limited','authentication-required','unavailable','disposed'],connected:['reconnecting','disconnected','degraded','rate-limited','authentication-required','unavailable','disposed'],reconnecting:['connected','disconnected','degraded','rate-limited','authentication-required','unavailable','disposed'],degraded:['connecting','connected','reconnecting','disconnected','rate-limited','authentication-required','unavailable','disposed'],'rate-limited':['connecting','connected','reconnecting','disconnected','degraded','authentication-required','unavailable','disposed'],'authentication-required':['disconnected','disposed'],unavailable:['connecting','disconnected','degraded','rate-limited','authentication-required','disposed'],disposed:[]});
const capabilities=Object.freeze(['stream','quote','history','catalogue','marketStatus','bidAsk','tradedPrice','tickVolume','actualVolume','timestamp','sequence','subscriptions','pagination']);
const own=(o,k)=>Object.hasOwn(o,k);
function fail(code,message){const e=Error(message||code);e.code=code;return e;}
function checkState(from,to){if(!STATES.includes(from)||!STATES.includes(to)||from!==to&&!transitions[from].includes(to))throw fail('INVALID_STATE','Invalid lifecycle transition '+from+' -> '+to);return to;}
function timestamp(value,unit='iso'){
 let n;
 if(unit==='iso'){
  if(typeof value!=='string'||! /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i.test(value))throw fail('INVALID_TIME','Timestamp requires explicit timezone');
  const day=value.slice(0,10),cal=Date.parse(day+'T00:00:00Z');
  if(!Number.isFinite(cal)||new Date(cal).toISOString().slice(0,10)!==day)throw fail('INVALID_TIME','Invalid calendar date');
  n=Date.parse(value);
 }else if(unit==='seconds'||unit==='milliseconds'){
  if(typeof value!=='number'||!Number.isFinite(value))throw fail('INVALID_TIME','Explicit numeric timestamp required');
  n=unit==='seconds'?value*1000:value;
 }else throw fail('INVALID_TIME','Unknown timestamp unit');
 if(!Number.isSafeInteger(n)||n<0||n>8640000000000000)throw fail('INVALID_TIME','Invalid UTC timestamp');
 return n;
}
function identity(context){
 if(!context||typeof context.provider!=='string'||! /^[a-z][a-z0-9-]{1,63}$/.test(context.provider)||typeof context.instrument!=='string'||! /^[A-Z0-9:._/-]{1,100}$/.test(context.instrument)||typeof context.providerSymbol!=='string'||! /^[A-Z0-9:._/-]{1,80}$/.test(context.providerSymbol))throw fail('INVALID_IDENTITY');
 return {provider:context.provider,instrument:context.instrument,providerSymbol:context.providerSymbol,assetClass:context.assetClass??null};
}
function numeric(v,{positive=false,allowNegative=false}={}){if(v==null)return null;if(typeof v!=='number'||!Number.isFinite(v)||positive&&!allowNegative&&v<=0)throw fail('INVALID_PRICE');return v;}
function normalizeEvent(raw,context,{receivedAt=Date.now(),futureToleranceMs=10000}={}){
 const id=identity(context);
 if(!raw||raw.symbol!==id.providerSymbol||!Number.isSafeInteger(receivedAt)||receivedAt<0||!Number.isSafeInteger(futureToleranceMs)||futureToleranceMs<0||futureToleranceMs>60000)throw fail('INVALID_EVENT');
 const t=timestamp(raw.originalTimestamp,raw.timestampUnit??'iso');
 if(t>receivedAt+futureToleranceMs)throw fail('FUTURE_EVENT');
 const opts={positive:true,allowNegative:context.allowNegative===true};
 const bid=numeric(raw.bid,opts),ask=numeric(raw.ask,opts),last=numeric(raw.lastTraded,opts),reportedLast=numeric(raw.reportedLast,opts);
 if(bid!==null&&ask!==null&&bid>ask)throw fail('CROSSED_QUOTE');
 if([bid,ask,last,reportedLast].every(x=>x===null))throw fail('MISSING_PRICE');
 const mid=bid!==null&&ask!==null?bid+(ask-bid)/2:null;
 if(mid!==null&&!Number.isFinite(mid))throw fail('INVALID_PRICE');
 const state=raw.marketState??null;
 if(state!==null&&!['open','closed','halted','preopen','postclose','unknown','tradeable','non-tradeable'].includes(state))throw fail('INVALID_MARKET_STATE');
 const seq=raw.sequence??null;
 if(seq!==null&&!(Number.isSafeInteger(seq)&&seq>=0)&&!(typeof seq==='string'&&/^[A-Za-z0-9._:-]{1,80}$/.test(seq)))throw fail('INVALID_SEQUENCE');
 const precision=raw.precision??null,minimumTick=numeric(raw.minimumTick,{positive:true});
 if(precision!==null&&(!Number.isInteger(precision)||precision<0||precision>18))throw fail('INVALID_PRECISION');
 return {...id,assetClass:id.assetClass??(typeof raw.assetType==='string'?raw.assetType:null),symbol:id.providerSymbol,time:t,originalTimestamp:raw.originalTimestamp,timestampUnit:raw.timestampUnit??'iso',providerTimestamp:raw.providerTimestamp??null,receivedAt,sequence:seq,marketState:state,bid,ask,mid,lastTraded:last,reportedLast,precision,minimumTick,priceBasis:mid!==null?'midpoint-derived':last!==null?'last-traded':'indicative',priceProvenance:raw.priceProvenance??'provider-quote',timestampProvenance:raw.timestampProvenance??'provider-timestamp',source:raw.source??null,stale:raw.stale===true,quoteAgeSeconds:raw.quoteAgeSeconds??null,qualityFlags:[...(raw.stale===true?['stale']:[]),...(state===null?['market-state-unknown']:[])]};
}
function candle(raw,context,{now=Date.now(),alignment='utc',futureToleranceMs=10000}={}){
 const id=identity(context),tf=TF[context.resolution]??context.resolution;
 if(!Object.values(TF).includes(tf)||!raw||raw.symbol!=null&&raw.symbol!==id.providerSymbol||raw.provider!=null&&raw.provider!==id.provider||raw.instrument!=null&&raw.instrument!==id.instrument)throw fail('INVALID_CANDLE_IDENTITY');
 const start=timestamp(raw.openTime,'milliseconds'),end=timestamp(raw.closeTime,'milliseconds'),width=WIDTH[tf];
 if(end<start||start>now+futureToleranceMs||alignment==='utc'&&(!width||start%width!==0||end!==start+width-1))throw fail('INVALID_CANDLE_TIME');
 const opts={positive:true,allowNegative:context.allowNegative===true},[open,high,low,close]=[raw.open,raw.high,raw.low,raw.close].map(v=>numeric(v,opts));
 if([open,high,low,close].some(v=>v===null)||low>Math.min(open,close)||high<Math.max(open,close)||low>high)throw fail('INVALID_OHLC');
 const tickVolume=raw.tickVolume??null,actualVolume=raw.actualVolume??null,volume=raw.volume??null;
 for(const v of [tickVolume,actualVolume,volume])if(v!==null&&(!Number.isFinite(v)||v<0))throw fail('INVALID_VOLUME');
 if(typeof raw.isOpen!=='boolean')throw fail('INVALID_COMPLETION');
 const volumeType=raw.volumeType??(tickVolume!==null?'tick':actualVolume!==null?'actual':'unknown');
 if(!['tick','actual','unknown','local-observation'].includes(volumeType)||volumeType==='tick'&&tickVolume===null||volumeType==='actual'&&actualVolume===null)throw fail('INVALID_VOLUME_TYPE');
 const priceBasis=context.priceBasis??raw.priceBasis??'unknown';
 if(raw.priceBasis!=null&&context.priceBasis!=null&&raw.priceBasis!==context.priceBasis)throw fail('PRICE_BASIS_MISMATCH');
 if(!['unknown','provider-ohlc','midpoint-derived','midpoint','bid','ask','last-traded','indicative'].includes(priceBasis))throw fail('INVALID_PRICE_BASIS');
 return {...id,symbol:id.providerSymbol,resolution:context.resolution,timeframe:tf,openTime:start,closeTime:end,open,high,low,close,volume:volume??tickVolume??actualVolume,volumeType,tickVolume,actualVolume,isOpen:raw.isOpen,completion:raw.isOpen?'open':'closed',priceBasis,source:raw.source??null,sourceProvenance:context.sourceProvenance??'provider-history',aggregationProvenance:raw.aggregationProvenance??null,qualityFlags:raw.partial?['partial']:[],originalOpenTime:raw.originalOpenTime??null, ...(raw.providerClosed?{providerClosed:true}:{}),...(raw.partial?{partial:true}:{})};
}
function history(rows,context,opts={}){
 if(!Array.isArray(rows)||!rows.length||rows.length>5000)throw fail('INVALID_HISTORY');
 const map=new Map();
 for(const raw of rows){const c=candle(raw,context,opts),old=map.get(c.openTime);if(!old||old.isOpen&&!c.isOpen||old.isOpen===c.isOpen)map.set(c.openTime,c);}
 const sorted=[...map.values()].sort((a,b)=>a.openTime-b.openTime);
 const gaps=[];for(let i=1;i<sorted.length;i++){if(sorted[i].openTime<=sorted[i-1].closeTime)throw fail('OVERLAPPING_HISTORY');if(sorted[i].openTime>sorted[i-1].closeTime+1)gaps.push({after:sorted[i-1].closeTime,before:sorted[i].openTime,status:'unclassified-session-gap'});}
 return {rows:sorted,gaps,partial:sorted.some(x=>x.isOpen)};
}
function storageKey(row){const id=identity(row);if(!Object.values(TF).includes(row.timeframe)||typeof row.priceBasis!=='string')throw fail('INVALID_STORAGE_KEY');return JSON.stringify([id.provider,id.instrument,row.timeframe,row.priceBasis]);}
// Exact sequence when supplied; otherwise timestamp plus complete quote fingerprint. Bounded per subscription.
function createEventWindow({limit=2048}={}){
 if(!Number.isInteger(limit)||limit<1||limit>8192)throw fail('INVALID_WINDOW');
 const seen=new Map();let latest=-Infinity,scope=null,sequence=-1;
 return Object.freeze({accept(event){const key=JSON.stringify([event.provider,event.instrument]);if(scope!==null&&scope!==key)return 'wrong-context';scope=key;
 if(event.time<latest||typeof event.sequence==='number'&&event.sequence<sequence)return 'out-of-order';
 const fingerprint=event.sequence!==null?JSON.stringify(['sequence',event.sequence]):JSON.stringify([event.time,event.bid,event.ask,event.lastTraded,event.reportedLast,event.marketState,event.stale]);
 if(seen.has(fingerprint))return 'duplicate';
 seen.set(fingerprint,true);if(seen.size>limit)seen.delete(seen.keys().next().value);
 latest=Math.max(latest,event.time);if(typeof event.sequence==='number')sequence=Math.max(sequence,event.sequence);return 'accepted';},size:()=>seen.size,clear(){seen.clear();latest=-Infinity;scope=null;sequence=-1;}});
}
function classify(error){if(error?.status===401||error?.status===403)return 'authentication-required';if(error?.status===429||error?.status===503)return 'rate-limited';if(error?.name==='AbortError'||error?.code==='CANCELLED'||/Cancelled|aborted/i.test(error?.message??''))return 'cancelled';if(error?.name==='TimeoutError'||/timeout/i.test(error?.message??''))return 'timeout';return 'unavailable';}
function validateAdapter(a){
 if(!a||typeof a.id!=='string'||!a.capabilities||!capabilities.every(k=>typeof a.capabilities[k]==='boolean')||!['connect','disconnect','subscribe','unsubscribe','latest','candles','active','marketStatus','health','connectionState','reconnect','dispose','restBlockedUntil'].every(k=>typeof a[k]==='function'))throw fail('INVALID_ADAPTER');return a;
}
// Underlying driver has the accepted read-only operations; no socket opens until subscription.
function createAdapter({id,caps,driver,contextFor,clock=Date.now,maxRequests=8,maxSubscriptions=1,requestTimeoutMs=12000}){
 if(!driver||typeof contextFor!=='function'||typeof id!=='string'||!capabilities.every(k=>typeof caps?.[k]==='boolean')||!Number.isInteger(maxRequests)||maxRequests<1||maxRequests>32||!Number.isInteger(maxSubscriptions)||maxSubscriptions<1||maxSubscriptions>8||!Number.isInteger(requestTimeoutMs)||requestTimeoutMs<1||requestTimeoutMs>30000)throw fail('INVALID_ADAPTER');
 for(const [cap,method] of [['quote','latest'],['history','candles'],['catalogue','active'],['stream','subscribe']])if(caps[cap]&&typeof driver[method]!=='function')throw fail('INVALID_ADAPTER');
 let state='disconnected',disposed=false,epoch=0,scopeAbort=new AbortController(),inflight=0,received=0,lastError=null,dropped=0,invalid=0,duplicates=0,outOfOrder=0,dedupPeak=0,lastRawAt=null,normalizationMs=null;const subscriptions=new Map();let serial=Promise.resolve();
 function set(next){if(state!==next)state=checkState(state,next);}
 function alive(){if(disposed)throw fail('DISPOSED');}
 function support(cap){alive();if(!caps[cap])throw fail('UNSUPPORTED_CAPABILITY','Unsupported capability: '+cap);}
 function context(symbol,resolution){const ctx=contextFor(symbol,resolution);if(!ctx||ctx.provider!==id||ctx.providerSymbol!==symbol&&ctx.instrument!==symbol)throw fail('INVALID_IDENTITY');identity(ctx);return ctx;}
 function report(e){const code=classify(e);if(code==='cancelled'||disposed)return;lastError=code;if(state==='authentication-required')return;set(code==='timeout'?'degraded':code);}
 async function request(cap,signal,fn){
  support(cap);if(state==='authentication-required')throw fail('AUTHENTICATION_REQUIRED');
  if(signal?.aborted)throw fail('CANCELLED','Cancelled');if(inflight>=maxRequests)throw fail('REQUEST_BUDGET');
  const generation=epoch,deadline=AbortSignal.timeout(requestTimeoutMs),abort=AbortSignal.any([scopeAbort.signal,deadline,...(signal?[signal]:[])]);inflight++;
  let cancel,work;
  try{
   const cancelled=new Promise((_,reject)=>{cancel=()=>reject(deadline.aborted&&!scopeAbort.signal.aborted&&!signal?.aborted?fail('TIMEOUT','Request timeout'):fail('CANCELLED','Cancelled'));abort.addEventListener('abort',cancel,{once:true});if(abort.aborted)cancel();});
   work=Promise.resolve().then(()=>{if(abort.aborted)throw fail('CANCELLED','Cancelled');return fn(abort);});
   const result=await Promise.race([work,cancelled]);
   if(disposed||epoch!==generation||abort.aborted)throw fail('CANCELLED','Cancelled');return result;
  }catch(e){if(epoch===generation)report(e);throw e;}finally{abort.removeEventListener('abort',cancel);if(work)void work.then(()=>inflight--,()=>inflight--);else inflight--;}
 }
 async function latest(symbol,signal,options){const ctx=context(symbol);return request('quote',signal,async s=>{const raw=await driver.latest(symbol,s,options);const value=normalizeEvent(raw,ctx,{receivedAt:clock()});received=value.receivedAt;return value;});}
 async function candles(symbol,resolution,count,signal){const ctx=context(symbol,resolution);if(!TF[resolution]||!ctx.resolution)throw fail('UNSUPPORTED_CAPABILITY','Unsupported timeframe');return request('history',signal,async s=>{const raw=await driver.candles(symbol,resolution,count,s),rows=history(raw,ctx,{now:clock()}).rows;if(raw.quality)Object.defineProperty(rows,'quality',{value:raw.quality,enumerable:false});return rows;});}
 async function active(signal,options){return request('catalogue',signal,async s=>(await driver.active(s,options)).map(row=>({...row,...context(row.symbol)})));}
 async function metadata(symbol,signal){if(typeof driver.metadata!=='function')throw fail('UNSUPPORTED_CAPABILITY');const ctx=context(symbol);return request('catalogue',signal,async s=>{const result=await driver.metadata(symbol,s);if(result.provider!==ctx.provider||result.instrument!==ctx.instrument||result.providerSymbol!==ctx.providerSymbol)throw fail('INVALID_IDENTITY');return result;});}
 async function marketStatus(symbol,signal){support('marketStatus');return (await latest(symbol,signal)).marketState;}
 function connect(){alive();if(state==='authentication-required')return Promise.reject(fail('AUTHENTICATION_REQUIRED'));if(state==='disconnected'||state==='unavailable'||state==='degraded'||state==='rate-limited')set('connecting');return Promise.resolve();}
 async function stopRecord(rec){if(rec.stopPromise)return rec.stopPromise;rec.abort.abort();rec.window.clear();rec.stopPromise=Promise.resolve(rec.start).catch(()=>{}).then(()=>rec.stop?.()).catch(()=>{}).finally(()=>{subscriptions.delete(rec.key);if(rec.external)rec.external.removeEventListener('abort',rec.externalAbort);if(!disposed&&!subscriptions.size&&state!=='authentication-required'&&state!=='rate-limited'&&state!=='unavailable')set('disconnected');});return rec.stopPromise;}
 async function subscribe(symbol,{resolution,onTick=()=>{},onCandle=()=>{},onStatus=()=>{},onResync=()=>{},onDiagnostic=()=>{},signal}={}){
  support('stream');const ctx=context(symbol,resolution);if(signal?.aborted)throw fail('CANCELLED','Cancelled');
  if(state==='authentication-required')throw fail('AUTHENTICATION_REQUIRED');
  // Wait for prior cancellation cleanup before reusing the connection slot.
  const closing=[...subscriptions.values()].filter(x=>x.stopPromise);if(closing.length)await Promise.all(closing.map(x=>x.stopPromise));
  alive();if(signal?.aborted)throw fail('CANCELLED','Cancelled');
  if(subscriptions.size>=maxSubscriptions)throw fail('SUBSCRIPTION_LIMIT');
  void connect();alive();if(signal?.aborted)throw fail('CANCELLED','Cancelled');if(subscriptions.size>=maxSubscriptions)throw fail('SUBSCRIPTION_LIMIT');
  const generation=epoch,key=Symbol(),rec={key,abort:new AbortController(),window:createEventWindow(),external:signal,stop:null,start:null,stopPromise:null};subscriptions.set(key,rec);
  const valid=()=>!disposed&&generation===epoch&&!rec.abort.signal.aborted&&subscriptions.get(key)===rec;
  const stop=()=>stopRecord(rec);rec.externalAbort=()=>{void stop();};signal?.addEventListener('abort',rec.externalAbort,{once:true});
  if(signal?.aborted){await stop();throw fail('CANCELLED','Cancelled');}
  const deliverStatus=v=>{if(!valid())return;const next={connected:'connected',reconnecting:'reconnecting',disconnected:'disconnected',error:'degraded','candle-unavailable':'degraded'}[v];if(next&&state!=='authentication-required'){if(next==='connected'&&['disconnected','unavailable'].includes(state))set('connecting');set(next);}onStatus(v);};
  rec.start=(async()=>{
   const off=await driver.subscribe(symbol,{resolution,signal:rec.abort.signal,onTick:raw=>{if(!valid())return;try{lastRawAt=clock();const start=globalThis.performance?.now?.()??Date.now();const tick=normalizeEvent(raw,ctx,{receivedAt:lastRawAt});const result=rec.window.accept(tick);normalizationMs=(globalThis.performance?.now?.()??Date.now())-start;dedupPeak=Math.max(dedupPeak,rec.window.size());if(result!=='accepted'){dropped++;if(result==='duplicate')duplicates++;else if(result==='out-of-order')outOfOrder++;else invalid++;onDiagnostic(result==='duplicate'?'duplicate':result==='out-of-order'?'outOfOrder':'invalid');return;}received=tick.receivedAt;onTick(tick,{normalizationMs,contiguousSequence:caps.contiguousSequence===true});}catch{dropped++;invalid++;onDiagnostic('invalid');}},onCandle:raw=>{if(!valid())return;try{const c=candle(raw,raw.resolution==null?ctx:context(symbol,raw.resolution),{now:clock()});onCandle(c);}catch{dropped++;}},onStatus:deliverStatus,onDiagnostic:k=>{if(!valid())return;dropped++;if(k==='outOfOrder')outOfOrder++;else invalid++;onDiagnostic(k);},onResync:async()=>{if(valid())await onResync();}});
   if(typeof off!=='function')throw fail('INVALID_ADAPTER');rec.stop=off;
   if(typeof off.setResolutions==='function')stop.setResolutions=values=>off.setResolutions(values);
  })();
  try{await rec.start;if(!valid())throw fail('CANCELLED','Cancelled');if(state==='connecting'||state==='degraded'||state==='rate-limited')set('connected');return stop;}
  catch(e){if(valid())report(e);await stop();throw e;}
 }
 function disconnect(){const task=async()=>{epoch++;scopeAbort.abort();scopeAbort=new AbortController();await Promise.all([...subscriptions.values()].map(stopRecord));if(!disposed)set('disconnected');};serial=serial.then(task,task);return serial;}
 async function reconnect(){await disconnect();await connect();} // Consumer resubscribes explicitly, no hidden duplicate connection.
 async function dispose(){if(disposed)return serial;disposed=true;set('disposed');return disconnect();}
 return Object.freeze(validateAdapter({id,capabilities:Object.freeze({...caps}),connect,disconnect,subscribe,unsubscribe:stop=>{if(typeof stop!=='function')throw fail('INVALID_SUBSCRIPTION');return stop();},latest,candles,active,metadata,marketStatus,health:()=>Object.freeze({state,receivedAt:received||null,lastError,dropped,invalid,duplicates,outOfOrder,lastRawAt,normalizationMs,dedupPeak,dedupEntries:[...subscriptions.values()].reduce((n,x)=>n+x.window.size(),0),inflight,subscriptions:subscriptions.size,retryAt:driver.restBlockedUntil?.()??0}),connectionState:()=>state,reconnect,dispose,restBlockedUntil:()=>driver.restBlockedUntil?.()??0}));
}
const biquoteCapabilities=Object.freeze({stream:true,quote:true,history:true,catalogue:true,marketStatus:true,bidAsk:true,tradedPrice:false,tickVolume:true,actualVolume:false,timestamp:true,sequence:false,subscriptions:true,pagination:false});
// Legacy Biquote display adapter only; not a grant for storage, redistribution or customer Pine execution.
function createExistingBiquoteAdapter({fetcher=fetch,signalR,clock=Date.now,automaticReconnect=false}={}){
 const core=globalThis.PSPBiquoteCore,rest=core.createBiquoteRest({fetcher,clock}),subscribe=core.createBiquoteStream({signalR,clock,automaticReconnect});
 const knownTypes=new Map();
 const contextFor=(symbol,resolution)=>{core.symbolName(symbol);if(resolution!=null)core.timeframe(resolution);return {provider:'biquote',providerSymbol:symbol,instrument:'BIQUOTE:'+symbol,assetClass:knownTypes.get(symbol)??null,resolution,priceBasis:'provider-ohlc',sourceProvenance:'biquote-provider'};};
 return createAdapter({id:'biquote',caps:biquoteCapabilities,clock,contextFor,driver:{...rest,subscribe,async active(signal,options){const rows=await rest.active(signal,options);if(options?.recent)knownTypes.clear();for(const row of rows)if(row.type)knownTypes.set(row.symbol,row.type);return rows;}}});
}
Object.defineProperty(globalThis,'PSPMarketData',{value:Object.freeze({TF,WIDTH,STATES,capabilities,checkState,timestamp,normalizeEvent,candle,history,storageKey,createEventWindow,classify,validateAdapter,createAdapter,createExistingBiquoteAdapter,biquoteCapabilities}),configurable:false,writable:false});
})();


/* Step 04: bounded parallel streaming. In-process only; no new provider URLs, secrets, persistence or routing. */
(()=>{'use strict';
const m=globalThis.PSPMarketData;
const err=(code,message=code)=>Object.assign(Error(message),{code});
const defaultLimits=Object.freeze({providers:3,connectionsPerProvider:1,subscriptions:3,consumersPerSubscription:8,pendingRequests:6,requestsPerMinute:120,queue:128,startupMs:12000,maxRetries:4});
function integer(v,min,max){if(!Number.isSafeInteger(v)||v<min||v>max)throw err('INVALID_LIMIT');return v;}
function createManager({definitions,create,clock=Date.now,mono=()=>globalThis.performance?.now?.()??Date.now(),limits={},monitorConfiguration={},offsetFor=()=>null,authorize=()=>{throw err('INELIGIBLE');}}={}){
 if(!Array.isArray(definitions)||typeof create!=='function'||typeof authorize!=='function')throw err('INVALID_MANAGER');
 const L=Object.freeze({...defaultLimits,...limits});for(const k of Object.keys(defaultLimits))integer(L[k],1,k==='startupMs'?30000:k==='requestsPerMinute'?15000:k==='queue'?2048:k==='maxRetries'?8:32);
 const defs=new Map(),slots=new Map();for(const d of definitions){if(!d||typeof d.id!=='string'||typeof d.resolve!=='function'||defs.has(d.id))throw err('INVALID_PROVIDER');defs.set(d.id,Object.freeze({...d}));}
 const monitor=globalThis.PSPProviderSelection.createMonitor({clock,mono,configuration:monitorConfiguration,offsetFor});let disposed=false,total=0,requests=0;const metrics={peakConnections:0,peakSubscriptions:0,peakQueue:0,peakRequests:0,listenerCount:0,overflow:0,rejected:0,processed:0};
 function alive(){if(disposed)throw err('DISPOSED');}
 function resolve(id,symbol,use){alive();const def=defs.get(id);if(!def)throw err('UNKNOWN_PROVIDER');authorize(id,use,symbol);const mapped=def.resolve(symbol,use);if(!mapped||typeof mapped.instrument!=='string'||typeof mapped.providerSymbol!=='string')throw err('UNSUPPORTED_INSTRUMENT');return mapped;}
 function slot(id,use,symbol){
  alive();if(!defs.has(id))throw err('UNKNOWN_PROVIDER');authorize(id,use,symbol);
  if(slots.has(id)){const existing=slots.get(id);if(existing.stopping)throw err('PROVIDER_STOPPING');return existing;}if(slots.size>=L.providers)throw err('PROVIDER_LIMIT');
  const adapter=m.validateAdapter(create(id));if(adapter.id!==id)throw err('PROVIDER_IDENTITY_MISMATCH');
  const s={id,adapter,records:new Map(),scope:new AbortController(),requests:0,requestTimes:[],metrics:{events:0,rejected:0,overflow:0,delivered:0,consumerErrors:0,queuePeak:0,lastMessageAt:null,lastEventAt:null,lastDeliveryAt:null,lastQueueMs:null,lastDeliveryMs:null,startupMs:null,reconnections:0,reconnectMs:null,requests:0,rateLimited:0},state:'disconnected',cooldown:0};slots.set(id,s);return s;
 }
 const keyOf=(mapped)=>mapped.instrument+'|'+mapped.providerSymbol;
 function safe(fn,...args){try{return fn?.(...args);}catch{return undefined;}}
 function clearConsumer(c){if(c.removed)return;c.removed=true;c.queue.length=0;if(c.signal){c.signal.removeEventListener('abort',c.abort);metrics.listenerCount--;}c.rec.consumers.delete(c.key);}
 function recordState(s,rec,state){rec.state=state;s.state=state;monitor.state(s.id,rec.mapped.instrument,rec.session,state);}
 function connectionCount(){let n=0;for(const s of slots.values())n+=s.records.size;return n;}
 function notePeaks(){metrics.peakConnections=Math.max(metrics.peakConnections,connectionCount());metrics.peakSubscriptions=Math.max(metrics.peakSubscriptions,total);}
 function beginRecovery(c){
  if(c.removed||!c.degraded||c.busy||c.recovering||!c.onResync)return;
  c.recovering=true;Promise.resolve().then(()=>c.removed?false:c.onResync()).then(ok=>{if(ok===true&&!c.removed){c.degraded=false;safe(c.onStatus,'connected');}},()=>{}).finally(()=>{c.recovering=false;});
 }
 function recover(c,reason){
  if(c.removed||c.degraded)return;c.degraded=true;c.queue.length=0;const {rec}=c;rec.s.metrics.overflow++;metrics.overflow++;monitor.issue(rec.s.id,rec.mapped.instrument,rec.session,reason==='consumer-error'?'consumerErrors':'overflow');
  safe(c.onStatus,'degraded');safe(c.onOverflow,{provider:rec.s.id,instrument:rec.mapped.instrument,reason,historyReconciliationRequired:true});
  // No silent resume after loss: consumer must explicitly confirm successful history reconciliation.
  beginRecovery(c);
 }
 function deliver(c,item){
  if(c.removed||c.degraded)return;
  if(c.busy){if(c.queue.length>=L.queue){recover(c,'queue-overflow');return;}c.queue.push(item);c.rec.s.metrics.queuePeak=Math.max(c.rec.s.metrics.queuePeak,c.queue.length);metrics.peakQueue=Math.max(metrics.peakQueue,c.queue.length);return;}
  const {rec}=c,sm=rec.s.metrics;let result;
  try{const start=mono();sm.lastQueueMs=Math.max(0,start-item.queued);result=item.kind==='tick'?c.onTick?.(item.value):c.onCandle?.(item.value);sm.lastDeliveryMs=Math.max(0,mono()-start);sm.lastDeliveryAt=clock();sm.delivered++;monitor.delivery(rec.s.id,rec.mapped.instrument,rec.session,sm.lastQueueMs,sm.lastDeliveryMs);}
  catch{sm.consumerErrors++;recover(c,'consumer-error');return;}
  if(result&&typeof result.then==='function'){c.busy=true;Promise.resolve(result).catch(()=>{sm.consumerErrors++;recover(c,'consumer-error');}).finally(()=>{c.busy=false;if(c.degraded)beginRecovery(c);while(!c.removed&&!c.degraded&&!c.busy&&c.queue.length)deliver(c,c.queue.shift());});}
 }
 function ingest(rec,kind,value,timing){
  if(rec.closing||rec.abort.signal.aborted)return;
  const s=rec.s,sm=s.metrics;sm.lastMessageAt=clock();
  // Adapter is responsible for normalization; validate identity and required numerical fields without re-normalizing.
  const identity=value&&value.provider===s.id&&value.instrument===rec.mapped.instrument&&value.providerSymbol===rec.mapped.providerSymbol;
  const valid=kind==='tick'?identity&&Number.isSafeInteger(value.time)&&Number.isSafeInteger(value.receivedAt)&&value.time<=value.receivedAt+10000&&(value.bid==null||value.ask==null||value.bid<=value.ask)&&[value.bid,value.ask,value.mid,value.lastTraded,value.reportedLast].every(v=>v==null||Number.isFinite(v))&&[value.bid,value.ask,value.mid,value.lastTraded,value.reportedLast].some(Number.isFinite):identity&&Number.isSafeInteger(value.openTime)&&Number.isSafeInteger(value.closeTime)&&value.closeTime>=value.openTime&&[value.open,value.high,value.low,value.close].every(Number.isFinite)&&value.low<=Math.min(value.open,value.close)&&value.high>=Math.max(value.open,value.close);
  if(!valid){sm.rejected++;metrics.rejected++;monitor.issue(s.id,rec.mapped.instrument,rec.session,'invalid');return;}
  if(kind==='tick'){sm.events++;sm.lastEventAt=value.receivedAt;metrics.processed++;monitor.tick(s.id,rec.mapped.instrument,rec.session,value,timing);}
  if(Array.isArray(value.qualityFlags))Object.freeze(value.qualityFlags);Object.freeze(value);
  const item={kind,value,queued:mono()};
  for(const c of rec.consumers.values()){if(kind==='candle'&&c.resolution!==value.resolution)continue;deliver(c,item);}
 }
 function stateEvent(rec,state){
  if(rec.closing||rec.abort.signal.aborted)return;const s=rec.s,sm=s.metrics;
  if(state==='reconnecting'){rec.reconnectAt=mono();sm.reconnections++;}
  if(state==='connected'&&rec.reconnectAt!=null){sm.reconnectMs=mono()-rec.reconnectAt;rec.reconnectAt=null;}
  recordState(s,rec,state==='connected'?'subscribed':state==='candle-unavailable'||state==='error'?'degraded':state);
  for(const c of rec.consumers.values())if(!c.removed)safe(c.onStatus,state);
 }
 function resolutions(rec){return [...new Set([...rec.consumers.values()].filter(c=>!c.removed&&c.resolution!=null).map(c=>c.resolution))].sort();}
 function syncResolution(rec){
  if(rec.closing||!rec.stop||rec.holds&&rec.consumers.size===0)return Promise.resolve();
  const next=resolutions(rec),signature=next.join(',');
  if(signature===rec.signature)return Promise.resolve();
  if(typeof rec.stop.setResolutions!=='function')return Promise.reject(err('UNSUPPORTED_CAPABILITY','Unsupported timeframe subscription change'));
  rec.signature=signature;
  const change=()=>{if(rec.closing)return;return rec.stop.setResolutions(next);};rec.change=rec.change.then(change,change).catch(e=>{rec.signature=null;stateEvent(rec,'candle-unavailable');throw e;});
  return rec.change;
 }
 function closeRecord(rec){
  if(rec.closing)return rec.closing;rec.abort.abort();for(const c of [...rec.consumers.values()])clearConsumer(c);rec.holds=0;rec.state='stopping';
  rec.closing=Promise.resolve(rec.start).catch(()=>{}).then(()=>rec.stop?.()).catch(()=>{}).finally(()=>{monitor.close(rec.s.id,rec.mapped.instrument,rec.session);rec.s.records.delete(rec.key);total--;if(!rec.s.records.size)rec.s.state='disconnected';});
  return rec.closing;
 }
 function release(c){
  if(c.releasePromise)return c.releasePromise;
  clearConsumer(c);const rec=c.rec;
  c.releasePromise=!rec.consumers.size&&!rec.holds?closeRecord(rec):syncResolution(rec).catch(()=>{});
  return c.releasePromise;
 }
 function start(rec,resolution){
  const started=mono(),s=rec.s;recordState(s,rec,'connecting');
  // The accepted adapter owns physical timeout and cancellation. Manager deadline aborts independently.
  const timer=setTimeout(()=>rec.abort.abort(),L.startupMs);
  rec.start=Promise.resolve(s.adapter.subscribe(rec.mapped.providerSymbol,{resolution,signal:rec.abort.signal,onTick:(v,t)=>ingest(rec,'tick',v,t),onDiagnostic:k=>monitor.issue(s.id,rec.mapped.instrument,rec.session,k),onCandle:v=>ingest(rec,'candle',v),onStatus:v=>stateEvent(rec,v),onResync:async()=>{if(rec.closing)return;await Promise.allSettled([...rec.consumers.values()].filter(c=>!c.removed&&c.onResync).map(c=>Promise.resolve().then(()=>c.onResync())));}})).then(stop=>{
   rec.stop=stop;if(rec.abort.signal.aborted||rec.closing)throw err('CANCELLED','Cancelled');
   rec.signature=resolution==null?'':String(resolution);s.metrics.startupMs=mono()-started;monitor.startup(s.id,rec.mapped.instrument,rec.session,s.metrics.startupMs);recordState(s,rec,'subscribed');return syncResolution(rec);
  }).catch(e=>{recordState(s,rec,m.classify(e));throw e;}).finally(()=>clearTimeout(timer));
 }
 async function subscribe(id,symbol,{resolution,signal,consumerId,onTick,onCandle,onStatus,onResync,onOverflow}={}){
  const mapped=resolve(id,symbol,'stream'),s=slot(id,'stream',symbol);if(!s.adapter.capabilities.stream)throw err('UNSUPPORTED_CAPABILITY');if(signal?.aborted)throw err('CANCELLED','Cancelled');
  if(resolution!=null&&!Object.hasOwn(m.TF,resolution))throw err('UNSUPPORTED_CAPABILITY','Unsupported timeframe');
  const key=keyOf(mapped);let rec=s.records.get(key);
  if(rec?.closing){await rec.closing;alive();if(signal?.aborted)throw err('CANCELLED','Cancelled');rec=s.records.get(key);}
  // A different-symbol switch waits for the old slot's teardown, never overlaps a second socket.
  const closing=[...s.records.values()].filter(x=>x.closing);if(!rec&&closing.length){await Promise.all(closing.map(x=>x.closing));alive();if(signal?.aborted)throw err('CANCELLED','Cancelled');rec=s.records.get(key);}
  let created=false;
  if(!rec){const cap=Math.min(L.connectionsPerProvider,defs.get(id).maxConnections??L.connectionsPerProvider);if(s.records.size>=cap||total>=L.subscriptions)throw err('SUBSCRIPTION_LIMIT');
   rec={s,key,mapped,session:Symbol(),abort:new AbortController(),consumers:new Map(),holds:0,start:null,stop:null,closing:null,signature:null,change:Promise.resolve(),state:'connecting',reconnectAt:null};monitor.open(s.id,mapped.instrument,rec.session);s.records.set(key,rec);total++;notePeaks();created=true;
  }
  const ckey=consumerId??Symbol();if(rec.consumers.has(ckey))throw err('DUPLICATE_CONSUMER');if(rec.consumers.size>=L.consumersPerSubscription)throw err('CONSUMER_LIMIT');
  const c={rec,key:ckey,resolution,signal,onTick,onCandle,onStatus,onResync,onOverflow,removed:false,busy:false,degraded:false,recovering:false,queue:[],releasePromise:null};rec.consumers.set(ckey,c);
  c.abort=()=>{void release(c);};if(signal){signal.addEventListener('abort',c.abort,{once:true});metrics.listenerCount++;}
  if(created)start(rec,resolution);
  try{
   await rec.start;if(c.removed||rec.abort.signal.aborted||disposed)throw err('CANCELLED','Cancelled');await syncResolution(rec);
   if(c.removed||disposed)throw err('CANCELLED','Cancelled');const off=()=>release(c);return off;
  }catch(e){await release(c);throw e;}
 }
 // Explicit same-symbol handoff by the existing chart; no idle grace timer or extra connection.
 function retain(id,symbol){
  const s=slots.get(id);if(!s||disposed)return ()=>{};
  const mapped=resolve(id,symbol,'stream'),rec=s.records.get(keyOf(mapped));if(!rec||rec.closing||!rec.stop||rec.state!=='subscribed')return ()=>{};
  if(rec.holds>=L.consumersPerSubscription)throw err('CONSUMER_LIMIT');rec.holds++;let done=false;return ()=>{if(done)return;done=true;if(rec.closing)return;rec.holds--;if(!rec.holds&&!rec.consumers.size)void closeRecord(rec);else void syncResolution(rec).catch(()=>{});};
 }
 function request(id,use,symbol,signal,fn,requested,resolution){
  const mapped=symbol!=null?resolve(id,symbol,use):null;const s=slot(id,use,symbol);if(signal?.aborted)return Promise.reject(err('CANCELLED','Cancelled'));
  const now=clock();if(now<s.cooldown)return Promise.reject(Object.assign(err('RATE_LIMITED'),{status:s.cooldownStatus??429,retryAt:s.cooldown}));
  while(s.requestTimes.length&&s.requestTimes[0]<=now-60000)s.requestTimes.shift();
  const quota=Math.min(L.requestsPerMinute,defs.get(id).requestsPerMinute??L.requestsPerMinute);
  if(s.requestTimes.length>=quota){s.metrics.rateLimited++;return Promise.reject(Object.assign(err('REQUEST_RATE_BUDGET'),{status:429,retryAt:s.requestTimes[0]+60000}));}
  if(requests>=L.pendingRequests||s.requests>=L.pendingRequests)return Promise.reject(err('REQUEST_BUDGET'));
  requests++;s.requests++;s.requestTimes.push(now);s.metrics.requests++;metrics.peakRequests=Math.max(metrics.peakRequests,requests);
  const combined=AbortSignal.any([s.scope.signal,...(signal?[signal]:[])]);
  const started=mono();return Promise.resolve().then(()=>fn(s.adapter,combined)).then(value=>{if(mapped&&!combined.aborted)monitor.request(id,mapped.instrument,use,mono()-started,value,null,requested,resolution);return value;}).catch(e=>{if(mapped&&!combined.aborted)monitor.request(id,mapped.instrument,use,mono()-started,null,e,requested,resolution);if(e?.status===429||e?.status===503){s.metrics.rateLimited++;s.cooldownStatus=e.status;s.cooldown=Math.max(s.cooldown,e.retryAt??now+10000);}throw e;}).finally(()=>{requests--;s.requests--;});
 }
 function view(id){if(!defs.has(id))throw err('UNKNOWN_PROVIDER');let closed=false,closing;
  function check(){if(closed)throw err('DISPOSED');alive();}
  return Object.freeze({
  id,subscribe:async(symbol,opts)=>{check();return subscribe(id,symbol,opts);},retain:symbol=>{check();return retain(id,symbol);},
  latest:async(symbol,signal,options)=>{check();return request(id,'quote',symbol,signal,(a,s)=>a.latest(resolve(id,symbol,'quote').providerSymbol,s,options));},
  candles:async(symbol,resolution,count,signal)=>{check();return request(id,'history',symbol,signal,(a,s)=>a.candles(resolve(id,symbol,'history').providerSymbol,resolution,count,s),count,resolution);},
  active:async (signal,options)=>{check();return request(id,'catalogue',null,signal,(a,s)=>a.active(s,options));},
  metadata:async(symbol,signal)=>{check();const mapped=resolve(id,symbol,'catalogue');return request(id,'catalogue',null,signal,(a,s)=>{if(typeof a.metadata!=='function')throw err('UNSUPPORTED_CAPABILITY');return a.metadata(mapped.providerSymbol,s);});},
  restBlockedUntil:()=>Math.max(slots.get(id)?.cooldown??0,slots.get(id)?.adapter.restBlockedUntil()??0),
  dispose:()=>{if(closing)return closing;closed=true;closing=disconnect(id);return closing;},health:()=>health()
 });}
 function health(){return {limits:L,activeProviders:[...slots.values()].filter(s=>s.records.size).length,connections:connectionCount(),subscriptions:total,pendingRequests:requests,...metrics,providers:[...slots.values()].map(s=>({id:s.id,state:s.state,connections:s.records.size,subscribed:[...s.records.values()].filter(r=>r.state==='subscribed').length,instruments:[...s.records.values()].map(r=>({instrument:r.mapped.instrument,providerSymbol:r.mapped.providerSymbol,state:r.state,consumers:r.consumers.size,resolutions:resolutions(r)})),consumers:[...s.records.values()].reduce((n,r)=>n+r.consumers.size,0),queue:[...s.records.values()].reduce((n,r)=>n+[...r.consumers.values()].reduce((a,c)=>a+c.queue.length,0),0),...s.metrics,adapter:s.adapter.health()}))};}
 async function disconnect(id){const s=slots.get(id);if(!s)return;if(s.stopping)return s.stopping;s.scope.abort();s.stopping=Promise.all([...s.records.values()].map(closeRecord)).then(()=>s.adapter.dispose()).finally(()=>{s.requestTimes.length=0;slots.delete(id);});return s.stopping;}
 let disposal;
 function dispose(){if(disposal)return disposal;disposed=true;disposal=Promise.all([...slots.keys()].map(disconnect)).then(()=>{monitor.dispose();});return disposal;}
 async function startMany(specs){alive();if(!Array.isArray(specs)||specs.length>L.subscriptions)throw err('SUBSCRIPTION_LIMIT');return Promise.allSettled(specs.map(x=>subscribe(x.id,x.symbol,x.options)));}
 return Object.freeze({subscribe,view,retain,startMany,disconnect,dispose,health,observation:monitor.snapshot,observations:monitor.all});
}
function createExistingBiquoteManager(options={}){
 // Only the existing read-only Biquote scope. No fixture registrations in this factory.
 const core=globalThis.PSPBiquoteCore,known=new Set(['XAUUSD','XAGUSD','EURUSD','GBPUSD','USDJPY','BTCUSD','ETHUSD']);
 return createManager({clock:options.clock??Date.now,definitions:[{id:'biquote',maxConnections:1,requestsPerMinute:15000,resolve:(symbol,use)=>{core.symbolName(symbol);if(use==='stream'&&!known.has(symbol))throw err('UNSUPPORTED_INSTRUMENT','Unverified Biquote symbol');return {instrument:'BIQUOTE:'+symbol,providerSymbol:symbol};}}],authorize:(id,use)=>{if(id!=='biquote'||!['stream','history','quote','catalogue'].includes(use))throw err('INELIGIBLE');},create:()=>{const a=m.createExistingBiquoteAdapter(options);return Object.freeze({...a,async active(signal,options){const rows=await a.active(signal,options);if(options?.recent)known.clear();for(const row of rows){if(row.brokerActive===false)known.delete(row.symbol);else known.add(row.symbol);}return rows;}});}});
}
Object.defineProperty(globalThis,'PSPParallelMarket',{value:Object.freeze({createManager,createExistingBiquoteManager,defaultLimits}),configurable:false,writable:false});
})();


/* Step 05. Bounded observed quality, explicit unknown metrics and symbol-specific selection.
 * No provider endpoints, credentials, fixture definitions, or permission grants.
 */
(()=>{'use strict';
const M=globalThis.PSPMarketData;
const fail=(code)=>Object.assign(Error(code),{code});
const monoDefault=()=>globalThis.performance?.now?.()??Date.now();
const weights=Object.freeze({freshness:.35,integrity:.25,stability:.20,completeness:.10,history:.10});
const defaults=Object.freeze({version:'5.0.0',weights,minSamples:20,maxSamples:512,windowMs:60000,warmupMs:10000,staleMs:15000,minCoverage:.65,minIntegrity:90,minStability:80,minImprovement:8,sustainMs:10000,minRetentionMs:30000,cooldownMs:30000,recoveryMs:10000,evaluateMs:1000,maxRecords:64,maxRoutes:16,maxDecisions:128});
function config(input={}){
 const c={...defaults,...input,weights:{...weights,...input.weights}};
 if(Object.keys(c.weights).length!==5||Object.values(c.weights).some(x=>!Number.isFinite(x)||x<0||x>1)||Math.abs(Object.values(c.weights).reduce((a,b)=>a+b,0)-1)>1e-9)throw fail('INVALID_WEIGHTS');
 for(const k of ['minSamples','maxSamples','windowMs','warmupMs','staleMs','sustainMs','minRetentionMs','cooldownMs','recoveryMs','evaluateMs','maxRecords','maxRoutes','maxDecisions'])if(!Number.isSafeInteger(c[k])||c[k]<1)throw fail('INVALID_CONFIGURATION');
 if(c.minSamples>c.maxSamples||c.maxSamples>4096||c.maxRecords>128||c.maxRoutes>32||c.maxDecisions>256||c.warmupMs>c.windowMs||c.windowMs>3600000||c.evaluateMs<100||c.staleMs>c.windowMs||['minCoverage','minIntegrity','minStability','minImprovement'].some(k=>!Number.isFinite(c[k])||c[k]<0||c[k]>(k==='minCoverage'?1:100))||typeof c.version!=='string'||c.version.length>40)throw fail('INVALID_CONFIGURATION');
 return Object.freeze({...c,weights:Object.freeze(c.weights)});
}
function ring(cap){const a=new Array(cap);let head=0,n=0;return {push(v){a[head]=v;head=(head+1)%cap;n=Math.min(n+1,cap);},values(){const out=[];for(let i=0;i<n;i++)out.push(a[(head-n+i+cap)%cap]);return out;},size:()=>n,clear(){a.fill(undefined);head=n=0;}};}
const validDuration=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0;
function stats(values){
 const a=values.filter(validDuration).sort((a,b)=>a-b),n=a.length;if(!n)return {count:0,min:null,median:null,mean:null,p95:null,p99:null,max:null};
 const pct=p=>a[Math.max(0,Math.ceil(p*n)-1)];
 return {count:n,min:a[0],median:n%2?a[(n-1)/2]:(a[n/2-1]+a[n/2])/2,mean:a.reduce((x,y)=>x+y,0)/n,p95:n>=20?pct(.95):null,p99:n>=100?pct(.99):null,max:a[n-1]};
}
function timestampQuality(q,offset=null){
 const has=q?.originalTimestamp!=null,src=q?.time,received=q?.receivedAt;
 if(!has)return {state:'missing',ageMs:null,estimatedDelayMs:null,confidence:'unavailable',precisionMs:null};
 try{if(!Number.isSafeInteger(src)||!Number.isSafeInteger(received)||M.timestamp(q.originalTimestamp,q.timestampUnit??'iso')!==src)throw Error('Invalid source timestamp');}catch{return {state:'invalid',ageMs:null,estimatedDelayMs:null,confidence:'unavailable',precisionMs:null};}
 const precision=typeof q.originalTimestamp==='string'?(/\.(\d+)(?:Z|[+-]\d\d:\d\d)$/.exec(q.originalTimestamp)?.[1]?.length??0):null;
 const precisionMs=precision===null?(q.timestampUnit==='milliseconds'?1:q.timestampUnit==='seconds'?1000:null):Math.max(.001,1000/10**precision);
 const age=received-src;
 if(age< -10000)return {state:'future',ageMs:null,estimatedDelayMs:null,confidence:'unavailable',precisionMs};
 // Only a documented independently supplied clock calibration may estimate one-way delay.
 // No production provider currently supplies this calibration.
 const calibrated=offset?.verified===true&&offset?.method==='documented-clock-calibration'&&Number.isFinite(offset.offsetMs)&&validDuration(offset.uncertaintyMs)&&offset.uncertaintyMs<=1000&&precisionMs!==null;
 const estimate=calibrated?age+offset.offsetMs:null;
 return {state:age<0?'clock-skew':precisionMs!==null&&precisionMs>=1000?'coarse':'observed',ageMs:age,estimatedDelayMs:estimate!==null&&estimate>=0?estimate:null,confidence:calibrated&&estimate>=0?'estimated':'unsynchronized',precisionMs,uncertaintyMs:calibrated?offset.uncertaintyMs:null};
}
function createMonitor({clock=Date.now,mono=monoDefault,configuration={},offsetFor=()=>null}={}){
 const c=config(configuration),records=new Map();let disposed=false;
 const key=(p,i)=>JSON.stringify([p,i]);
 function record(p,i,basis='unknown'){
  if(disposed)throw fail('DISPOSED');
  if(typeof p!=='string'||typeof i!=='string'||p.length>80||i.length>160)throw fail('INVALID_IDENTITY');
  const k=key(p,i);let x=records.get(k);if(x)return x;
  if(records.size>=c.maxRecords){const evict=[...records].find(([,v])=>!v.session);if(!evict)throw fail('MONITOR_LIMIT');records.delete(evict[0]);}
  const now=mono();x={provider:p,instrument:i,basis,session:null,started:now,changed:now,state:'unknown',market:null,last:null,lastMono:null,quality:null,sequence:null,samples:ring(c.maxSamples),requests:ring(c.maxSamples),states:ring(c.maxSamples),errors:ring(c.maxSamples),history:ring(32),counts:{valid:0,invalid:0,duplicate:0,outOfOrder:0,stale:0,missingSequence:0,missingTicks:0,interruptions:0,reconnects:0,rateLimits:0,requestErrors:0,overflow:0,consumerErrors:0,distinctChanges:0},lastPrice:null,connectedSince:null,recoveredAt:null};records.set(k,x);return x;
 }
 function open(p,i,session,basis='unknown'){const x=record(p,i,basis);if(x.session===session)return;x.session=session;x.started=mono();x.changed=x.started;x.state='connecting';x.lastMono=null;x.firstValid=null;x.last=null;x.market=x.lastQuoteReceipt!=null?x.market:null;x.quality=x.lastQuoteReceipt!=null?x.quality:null;x.delivery?.clear();x.authAt=null;x.rateAt=null;x.sequence=null;x.lastPrice=null;x.connectedSince=null;x.recoveredAt=null;x.samples.clear();x.states.clear();x.errors.clear();x.counts={valid:0,invalid:0,duplicate:0,outOfOrder:0,stale:0,missingSequence:0,missingTicks:0,interruptions:0,reconnects:0,rateLimits:0,requestErrors:0,overflow:0,consumerErrors:0,distinctChanges:0};}
 function current(p,i,s){const x=records.get(key(p,i));return x&&x.session===s?x:null;}
 function close(p,i,s){const x=current(p,i,s);if(!x)return;x.session=null;x.state='disconnected';x.changed=mono();x.samples.clear();x.errors.clear();x.states.clear();x.requests.clear();x.history.clear();x.delivery?.clear();x.lastMono=null;x.lastPrice=null;x.sequence=null;}
 function state(p,i,s,value){const x=current(p,i,s);if(!x)return;const now=mono(),old=x.state;
  if(old===value)return;
  if(['connected','subscribed'].includes(old)&&!['connected','subscribed'].includes(value))x.counts.interruptions++;
  if(value==='connected'||value==='subscribed'){if(old==='reconnecting'||old==='disconnected'||old==='degraded'){x.counts.reconnects++;x.recoveredAt=now;}x.connectedSince=now;}
  x.states.push({at:now,prior:old,duration:Math.max(0,now-x.changed)});x.state=value;x.changed=now;
 }
 function issue(p,i,s,kind){const x=current(p,i,s);if(!x)return;if(!['invalid','duplicate','outOfOrder','overflow','consumerErrors'].includes(kind))return;x.counts[kind]++;x.errors.push({at:mono(),kind});}
 function tick(p,i,s,q,timing={}){
  const x=current(p,i,s);if(!x)return;
  if(!q||q.provider!==p||q.instrument!==i){issue(p,i,s,'invalid');return;}
  const now=mono(),quality=timestampQuality(q,offsetFor(p,i));if(['invalid','missing','future'].includes(quality.state)){issue(p,i,s,'invalid');return;}
  x.market=q.marketState??null;x.quality=quality;x.basis=q.priceBasis??'unknown';
  if(q.stale===true||quality.ageMs>c.staleMs){x.counts.stale++;}
  const interval=x.lastMono===null?null:Math.max(0,now-x.lastMono),price=q.mid??q.lastTraded??q.reportedLast??null;
  if(x.lastPrice!==null&&price!==x.lastPrice)x.counts.distinctChanges++;x.lastPrice=price;
  // Sequence continuity is unknown unless provider explicitly documents contiguous integer sequence semantics.
  let gap=null;if(timing.contiguousSequence===true&&Number.isSafeInteger(q.sequence)){gap=x.sequence===null?0:Math.max(0,q.sequence-x.sequence-1);x.sequence=q.sequence;x.counts.missingTicks+=gap;}else{x.counts.missingSequence++;}
  x.counts.valid++;x.last=q.receivedAt;if(x.firstValid==null||x.lastMono!==null&&now-x.lastMono>c.staleMs)x.firstValid=now;x.lastMono=now;
  x.samples.push({at:now,interval,age:quality.ageMs,delay:quality.estimatedDelayMs,normalization:timing.normalizationMs??null,spread:q.bid!=null&&q.ask!=null?q.ask-q.bid:null,gap,stale:q.stale===true||quality.ageMs>c.staleMs,queue:null,delivery:null});
 }
 function delivery(p,i,s,queue,elapsed){const x=current(p,i,s);if(!x)return; // separate per-delivery ring, not additional quote samples
  if(!x.delivery)x.delivery=ring(c.maxSamples);x.delivery.push({at:mono(),queue,elapsed});
 }
 function request(p,i,type,elapsed,result,error,requested,resolution){
  if(disposed||!i)return;const x=record(p,i);const at=mono();
  if(error){if(error.code==='CANCELLED'||error.name==='AbortError')return;x.counts.requestErrors++;if(error.status===429||error.status===503){x.counts.rateLimits++;x.rateAt=at;}if(error.status===401||error.status===403)x.authAt=at;if(type==='history')x.history.push({at,available:false,invalid:null,reason:'request-error'});}
  else if(type==='quote'&&result){x.market=result.marketState??null;x.quality=timestampQuality(result,offsetFor(p,i));x.lastQuoteReceipt=result.receivedAt;x.lastQuoteSource=result.time;x.lastReportedMarketState=result.marketState??null;}
  else if(type==='history'&&Array.isArray(result)){
   const seen=new Set();let invalid=0,duplicates=0,gaps=0,prior=null;const width=M.WIDTH[M.TF[resolution]];
   for(const row of result){if(row.provider!==p||row.instrument!==i||row.resolution!==resolution||!width||row.openTime%width!==0||row.closeTime!==row.openTime+width-1||![row.open,row.high,row.low,row.close].every(Number.isFinite)||row.low>Math.min(row.open,row.close)||row.high<Math.max(row.open,row.close))invalid++;if(seen.has(row.openTime))duplicates++;seen.add(row.openTime);if(prior!==null&&row.openTime>prior+width)gaps++;prior=row.openTime;}
   x.history.push({at,available:result.length>0,returned:result.length,requested,invalid:invalid+(result.quality?.rejected??0),duplicates:duplicates+(result.quality?.duplicates??0),rawCount:result.quality?.rawCount??null,unclassifiedGaps:gaps,coverage:Number.isFinite(requested)&&requested>0?Math.min(1,result.length/requested):null,priceBasis:result[0]?.priceBasis??null});
  }
  x.requests.push({at,type,elapsed,ok:!error});
 }
 function snapshot(p,i){
  const x=records.get(key(p,i));if(!x)return null;const now=mono(),cut=now-c.windowMs,filter=a=>a.values().filter(v=>v.at>=cut);
  const rows=filter(x.samples),errors=filter(x.errors),req=filter(x.requests),hist=filter(x.history),deliver=x.delivery?filter(x.delivery):[];
  const n=rows.length,span=n>1?Math.max(0,rows.at(-1).at-Math.max(cut,x.firstValid??rows[0].at)):0,age=x.lastMono===null?null:Math.max(0,now-x.lastMono),closed=['closed','halted','preopen','postclose','non-tradeable','holiday','maintenance'].includes(x.market);
  const hard=['authentication-required','rate-limited','unavailable','disconnected','disposed','degraded','error','reconnecting'].includes(x.state);
  const healthy=['connected','subscribed'].includes(x.state);
  const auth=x.authAt!=null&&x.authAt>=cut,rate=x.rateAt!=null&&x.rateAt>=cut;
  const invalid=errors.filter(v=>v.kind==='invalid').length,out=errors.filter(v=>v.kind==='outOfOrder').length,dup=errors.filter(v=>v.kind==='duplicate').length,overflow=errors.filter(v=>v.kind==='overflow'||v.kind==='consumerErrors').length;
  const lastHistory=hist.at(-1)??null;
  const corrupt=!!lastHistory&&(lastHistory.invalid>0||lastHistory.duplicates>0);
  let quality=auth?'authentication-required':rate?'rate-limited':corrupt||invalid>0?'invalid-data':closed?'closed-market':hard?x.state:age!==null&&age>c.staleMs||rows.at(-1)?.stale?'stale':overflow?'degraded':!healthy?'unknown':n<c.minSamples||span<c.warmupMs?'warming-up':'healthy';
  const duration=Math.min(c.windowMs,Math.max(0,now-x.started));let up=healthy?Math.min(duration,now-x.changed):0;
  for(const v of filter(x.states))if(['connected','subscribed'].includes(v.prior))up+=Math.min(v.duration,Math.max(0,v.at-cut));
  const sequenceKnown=n>0&&rows.every(v=>v.gap!==null),gaps=sequenceKnown?rows.reduce((a,v)=>a+v.gap,0):null;
  return {provider:p,instrument:i,priceBasis:x.basis,sessionActive:x.session!==null,marketState:x.market,lastReportedMarketState:x.lastReportedMarketState??null,state:x.state,quality,clockQuality:x.quality,lastValidAt:x.last,lastQuoteReceipt:x.lastQuoteReceipt??null,lastQuoteSource:x.lastQuoteSource??null,ageMs:age,sampleCount:n,observationMs:span,windowMs:c.windowMs,counts:{...x.counts},rolling:{invalid,outOfOrder:out,duplicate:dup,overflow,stale:rows.filter(v=>v.stale).length},uptime:duration>0?Math.min(1,up/duration):null,recoveredMs:x.recoveredAt===null?null:now-x.recoveredAt,completeness:sequenceKnown?n/(n+gaps):null,history:lastHistory,interArrival:stats(rows.map(v=>v.interval)),quoteAge:stats(rows.map(v=>v.age)),estimatedDelay:stats(rows.map(v=>v.delay)),normalization:stats(rows.map(v=>v.normalization)),spread:stats(rows.map(v=>v.spread)),queue:stats(deliver.map(v=>v.queue)),delivery:stats(deliver.map(v=>v.elapsed)),requestResponse:stats(req.filter(v=>v.type==='quote'&&v.ok).map(v=>v.elapsed)),historyDuration:stats(req.filter(v=>v.type==='history'&&v.ok).map(v=>v.elapsed)),startupMs:x.startupMs??null};
 }
 function startup(p,i,s,ms){const x=current(p,i,s);if(x&&validDuration(ms))x.startupMs=ms;}
 return Object.freeze({open,close,state,issue,tick,delivery,request,startup,snapshot,all:()=>[...records.values()].map(x=>snapshot(x.provider,x.instrument)),size:()=>records.size,dispose(){disposed=true;records.clear();}});
}
const clamp=x=>Math.max(0,Math.min(100,x));
function score(observation,eligible,configuration={},at=Date.now()){
 const c=config(configuration),o=observation,reason=[];
 if(eligible!==true)reason.push('ineligible');
 if(!o)reason.push('no-observation');
 else {if(o.quality!=='healthy')reason.push(o.quality);if(o.sampleCount<c.minSamples||o.observationMs<c.warmupMs)reason.push('insufficient-observation');if(o.recoveredMs!==null&&o.recoveredMs<c.recoveryMs)reason.push('recovery-qualification');}
 const components={freshness:null,integrity:null,stability:null,completeness:null,history:null};
 if(o){
  // Arrival freshness is not network latency. Missing calibrated delay reduces coverage.
  if(o.ageMs!==null&&o.clockQuality?.confidence==='estimated'&&o.estimatedDelay.median!==null)components.freshness=clamp(100*(1-Math.max(o.ageMs,o.estimatedDelay.median)/c.staleMs));
  if(o.sampleCount>0)components.integrity=clamp(100*(1-(o.rolling.invalid+o.rolling.outOfOrder+o.rolling.overflow+o.rolling.stale)/Math.max(1,o.sampleCount+o.rolling.invalid+o.rolling.outOfOrder)));
  if(o.uptime!==null)components.stability=clamp(100*o.uptime);
  if(o.completeness!==null)components.completeness=clamp(o.completeness*100);
  if(o.history?.available&&o.history.invalid===0&&o.history.duplicates===0&&o.history.coverage!==null)components.history=clamp(o.history.coverage*100);
 }
 if(components.integrity!==null&&components.integrity<c.minIntegrity)reason.push('integrity-threshold');
 if(components.stability!==null&&components.stability<c.minStability)reason.push('stability-threshold');
 const missing=Object.keys(components).filter(k=>components[k]===null),coverage=Object.keys(components).filter(k=>components[k]!==null).reduce((a,k)=>a+c.weights[k],0);
 // Unknown components contribute no points, with no renormalization or perfect imputations.
 const composite=o&&reason.length===0&&coverage+1e-9>=c.minCoverage?Object.keys(components).reduce((a,k)=>a+(components[k]??0)*c.weights[k],0):null;
 if(coverage+1e-9<c.minCoverage)reason.push('insufficient-coverage');
 return {provider:o?.provider??null,instrument:o?.instrument??null,eligible:eligible===true,components,composite,coverage,confidence:composite===null?'insufficient':coverage>=.999999?'high':'partial',quality:o?.quality??'unknown',sampleCount:o?.sampleCount??0,observationMs:o?.observationMs??0,lastValidAt:o?.lastValidAt??null,missing,reasons:reason,at,version:c.version};
}
function sameContract(a,b){return !!a&&!!b&&['instrument','assetClass','marketType','contractType','currency','quoteBasis','historyBasis','precision','session'].every(k=>a[k]!=null&&a[k]===b[k]);}
function createSelector({configuration={},clock=Date.now,mono=monoDefault,authorize=()=>false}={}){
 const c=config(configuration),routes=new Map(),log=ring(c.maxDecisions);
 function eligible(candidate,contract){try{return typeof candidate.provider==='string'&&typeof candidate.instrument==='string'&&typeof candidate.alias==='string'&&authorize(candidate)===true&&sameContract(candidate.contract,contract)&&(!candidate.observation||candidate.observation.provider===candidate.provider&&candidate.observation.instrument===candidate.instrument);}catch{return false;}}
 function evaluate(contract,candidates){
  if(!contract||typeof contract.instrument!=='string')throw fail('INVALID_CONTRACT');
  const key=JSON.stringify(['instrument','assetClass','marketType','contractType','currency','quoteBasis','historyBasis','precision','session'].map(k=>contract[k])),now=mono();let route=routes.get(key);if(!route){if(routes.size>=c.maxRoutes){const inactive=[...routes].find(([,v])=>!v.pins&&!v.committing);if(!inactive)throw fail('ROUTE_LIMIT');routes.delete(inactive[0]);}route={provider:null,selectedAt:now,challenger:null,since:now,lastSwitch:null};routes.set(key,route);}
  if(route.committing)return route.pending;const suitable=candidates.filter(x=>eligible(x,contract));
  const ranked=suitable.map(x=>({candidate:x,result:score(x.observation,true,c,clock())})).sort((a,b)=>(b.result.composite??-1)-(a.result.composite??-1)||a.candidate.provider.localeCompare(b.candidate.provider));
  const incumbent=ranked.find(x=>x.candidate.provider===route.provider),best=ranked.find(x=>x.result.composite!==null);
  let target=route.provider,reason='retain',proposed=false;
  if(!incumbent){target=route.provider!==null?null:suitable.length===1?suitable[0].provider:best?.candidate.provider??suitable.find(x=>x.incumbent===true)?.provider??null;reason=target?'initial-selection':'unavailable';}
  else if(suitable.length===1){reason='only-eligible-source';}
  else if(best&&best.candidate.provider!==route.provider&&incumbent.result.composite!==null&&best.result.composite>=incumbent.result.composite+c.minImprovement){
   if(route.challenger!==best.candidate.provider){route.challenger=best.candidate.provider;route.since=now;}
   if(now-route.since>=c.sustainMs&&now-route.selectedAt>=c.minRetentionMs&&(route.lastSwitch===null||now-route.lastSwitch>=c.cooldownMs)){target=best.candidate.provider;reason='sustained-improvement';proposed=true;}else reason='hysteresis';
  }else{route.challenger=null;}
  // Existing source loss is not an implicit cross-provider failover. Transition requires validated snapshot and explicit commit.
  if(route.provider!==null&&target!==route.provider)proposed=true;
  if(route.provider===null&&target!==null){route.provider=target;route.selectedAt=now;}
  const decision={instrument:contract.instrument,previous:route.provider,selected:route.provider,candidate:target,proposed,reason,at:clock(),version:c.version,scores:candidates.map(x=>score(x.observation,eligible(x,contract),c,clock()))};route.pending=decision;log.push(decision);return decision;
 }
 function routeKey(contract){return JSON.stringify(['instrument','assetClass','marketType','contractType','currency','quoteBasis','historyBasis','precision','session'].map(k=>contract[k]));}
 function pin(contract){const route=routes.get(routeKey(contract));if(!route)throw fail('INVALID_ROUTE');route.pins=(route.pins??0)+1;let released=false;return ()=>{if(released)return;released=true;route.pins--;};}
 function commit(contract,decision,accept=()=>true){const route=routes.get(routeKey(contract));if(!route||route.committing||route.pending!==decision||!decision.proposed||decision.previous!==route.provider||decision.candidate===null)throw fail('OBSOLETE_TRANSITION');route.committing=true;
  try{if(accept()!==true)return false;route.provider=decision.candidate;route.selectedAt=mono();route.lastSwitch=route.selectedAt;route.challenger=null;log.push({instrument:contract.instrument,selected:route.provider,previous:decision.previous,reason:'validated-transition',at:clock(),version:c.version});return true;}finally{route.committing=false;}
 }
 return Object.freeze({evaluate,commit,pin,eligible,decisions:()=>log.values(),dispose(){routes.clear();log.clear();}});
}
// The router uses actual manager views. Multi-source transitions require a consumer-owned synchronous
// snapshot replacement boundary; no mixed candle history or automatic outage failover.
function createRouter({manager,candidatesFor,authorize,configuration={},clock=Date.now,mono=monoDefault}){
 const c=config(configuration),selector=createSelector({configuration:c,clock,mono,authorize});const views=new Map(),active=new Set(),transitionOwners=new Set();let disposed=false;
 function view(id){if(!views.has(id))views.set(id,manager.view(id));return views.get(id);}
 function candidates(symbol){if(disposed)throw fail('DISPOSED');const rows=candidatesFor(symbol);if(!Array.isArray(rows)||rows.length>3||new Set(rows.map(x=>x.provider)).size!==rows.length)throw fail('INVALID_CANDIDATES');return rows;}
 function choose(symbol){const rows=candidates(symbol),contract=rows[0]?.contract;if(!contract)throw fail('NO_ELIGIBLE_PROVIDER');const inputs=rows.map(x=>({...x,observation:manager.observation(x.provider,x.instrument)}));const d=selector.evaluate(contract,inputs),selected=rows.find(x=>x.provider===d.selected&&selector.eligible(x,contract));if(!selected)throw fail('NO_ELIGIBLE_PROVIDER');return {contract,rows,selected,decision:d};}
 function source(symbol){return choose(symbol).selected;}
 function assertQuote(q,x){if(q.provider!==x.provider||q.instrument!==x.instrument||q.priceBasis!==x.contract.quoteBasis)throw fail('SOURCE_MISMATCH');return q;}
 function assertHistory(rows,x){if(!Array.isArray(rows)||!rows.length||rows.some(y=>y.provider!==x.provider||y.instrument!==x.instrument||y.priceBasis!==x.contract.historyBasis))throw fail('HISTORY_SOURCE_MISMATCH');return rows;}
 async function latest(symbol,signal,options){const x=source(symbol),q=assertQuote(await view(x.provider).latest(x.alias,signal,options),x);if(signal?.aborted||source(symbol).provider!==x.provider)throw fail('OBSOLETE_QUOTE');return q.symbol===symbol?q:{...q,symbol};}
 async function candles(symbol,resolution,count,signal){const x=source(symbol),rows=assertHistory(await view(x.provider).candles(x.alias,resolution,count,signal),x);if(signal?.aborted||source(symbol).provider!==x.provider)throw fail('OBSOLETE_HISTORY');return rows;}
 async function subscribe(symbol,opts={}){
  const initial=choose(symbol);if(opts.signal?.aborted)throw fail('CANCELLED');if(initial.rows.length>1&&transitionOwners.has(symbol))throw fail('ROUTE_ALREADY_OWNED');if(initial.rows.length>1)transitionOwners.add(symbol);const unpin=selector.pin(initial.contract);let selected=initial.selected,closed=false,lastEval=-Infinity,busy=false,evaluationQueued=false,stopPromise;
  const abort=new AbortController(),handles=new Map(),signal=AbortSignal.any([abort.signal,...(opts.signal?[opts.signal]:[])]);
  async function stop(){if(stopPromise)return stopPromise;closed=true;abort.abort();opts.signal?.removeEventListener('abort',cancel);active.delete(stop);transitionOwners.delete(symbol);unpin();stopPromise=Promise.allSettled([...handles.values()].map(fn=>fn())).then(()=>{});return stopPromise;}
  function cancel(){void stop();}opts.signal?.addEventListener('abort',cancel,{once:true});active.add(stop);
  async function evaluate(){
   if(closed||signal.aborted||busy||!opts.onTransition||mono()-lastEval<c.evaluateMs)return;lastEval=mono();busy=true;
   try{const d=choose(symbol).decision;if(!d.proposed||d.candidate===null)return;const next=candidates(symbol).find(x=>x.provider===d.candidate);
    if(!next||!handles.has(next.provider)||!selector.eligible(next,initial.contract)||!opts.resolution)return;
    const rows=assertHistory(await view(next.provider).candles(next.alias,opts.resolution,opts.historyCount??50,signal),next);if(rows.quality?.rejected>0||rows.quality?.duplicates>0)return;
    if(closed||signal.aborted||!selector.eligible(next,initial.contract))return;const latestDecision=choose(symbol).decision;if(!latestDecision.proposed||latestDecision.candidate!==next.provider)return;
    // Synchronous acceptance is required: caller atomically resets history/indicator generation before source commit.
    if(!selector.commit(initial.contract,latestDecision,()=>opts.onTransition({previous:selected.provider,provider:next.provider,providerInstrument:next.instrument,instrument:symbol,resolution:opts.resolution,rows,decision:latestDecision})))return;
    const old=selected;selected=next;
    const release=handles.get(old.provider);handles.delete(old.provider);if(release)await release();
   }catch{/* retain old source when transition prerequisites fail */}finally{busy=false;}
  }
  function scheduleEvaluation(){if(evaluationQueued||closed||busy||mono()-lastEval<c.evaluateMs)return;evaluationQueued=true;void Promise.resolve().then(()=>{evaluationQueued=false;return evaluate();});}
  async function start(x){const off=await view(x.provider).subscribe(x.alias,{...opts,signal,onTick:q=>{if(closed||signal.aborted)return;if(!selector.eligible(x,initial.contract)){if(x.provider===selected.provider)opts.onStatus?.('unavailable');return;}try{assertQuote(q,x);}catch{return;}if(initial.rows.length>1)scheduleEvaluation();if(x.provider===selected.provider)return opts.onTick?.(q.symbol===symbol?q:{...q,symbol});},onCandle:row=>{if(!closed&&!signal.aborted&&x.provider===selected.provider&&selector.eligible(x,initial.contract)&&row.provider===x.provider&&row.instrument===x.instrument&&row.priceBasis===x.contract.historyBasis)return opts.onCandle?.(row.symbol===symbol?row:{...row,symbol});},onStatus:v=>{if(!closed&&x.provider===selected.provider)opts.onStatus?.(v);},onResync:()=>!closed&&x.provider===selected.provider?opts.onResync?.():undefined,onOverflow:e=>{if(x.provider===selected.provider)opts.onOverflow?.(e);}});if(closed||signal.aborted){await off();throw fail('CANCELLED');}handles.set(x.provider,off);}
  try{
   const selectedStart=start(selected);
   const others=opts.onTransition?initial.rows.filter(x=>x.provider!==selected.provider&&selector.eligible(x,initial.contract)).map(x=>start(x).catch(()=>{})):[];
   void Promise.allSettled(others);await selectedStart;return stop;
  }catch(e){await stop();throw e;}
 }
 return Object.freeze({latest,candles,subscribe,retain:symbol=>{const x=source(symbol);return view(x.provider).retain(x.alias);},active:(signal,options)=>{const x=source(null);return view(x.provider).active(signal,options);},metadata:async(symbol,signal)=>{const x=source(symbol),detail=await view(x.provider).metadata(x.alias,signal);if(signal?.aborted||source(symbol).provider!==x.provider||detail.providerSymbol!==x.alias||detail.instrument!==x.instrument)throw fail('INVALID_IDENTITY');return detail;},restBlockedUntil:()=>Math.max(0,...[...views.values()].map(v=>v.restBlockedUntil())),selection:symbol=>choose(symbol).decision,health:()=>manager.health(),observations:()=>manager.observations(),decisions:selector.decisions,async dispose(){if(disposed)return;disposed=true;await Promise.allSettled([...active].map(fn=>fn()));selector.dispose();await manager.dispose();}});
}
function createExistingBiquoteRouter(options={}){
 const manager=globalThis.PSPParallelMarket.createExistingBiquoteManager(options);
 // Provider-specific identity only: these are not cross-provider equivalence assertions.
 const candidatesFor=symbol=>{const alias=symbol??'XAUUSD';globalThis.PSPBiquoteCore.symbolName(alias);const instrument='BIQUOTE:'+alias;return [{provider:'biquote',instrument,alias,contract:{instrument,assetClass:'provider-specific',marketType:'provider-specific',contractType:'provider-specific',currency:'provider-specific',quoteBasis:'midpoint-derived',historyBasis:'provider-ohlc',precision:'provider-specific',session:'provider-specific'}}];};
 return createRouter({manager,candidatesFor,authorize:x=>x.provider==='biquote',clock:options.clock??Date.now});
}
Object.defineProperty(globalThis,'PSPProviderSelection',{value:Object.freeze({defaults,config,stats,timestampQuality,createMonitor,score,sameContract,createSelector,createRouter,createExistingBiquoteRouter}),configurable:false,writable:false});
})();
