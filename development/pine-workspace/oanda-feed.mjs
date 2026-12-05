// Server-only OANDA adapter. Actual network access requires the authoritative reviewed registry.
import {requireEligible} from './provider-registry.mjs';
import '../../advanced-chart-preview/biquote-core.js';
const symbols=Object.freeze({'OANDA:XAUUSD':'XAU_USD','OANDA:EURUSD':'EUR_USD','OANDA:GBPUSD':'GBP_USD','OANDA:USDJPY':'USD_JPY','OANDA:AUDUSD':'AUD_USD','OANDA:USDCAD':'USD_CAD','OANDA:USDCHF':'USD_CHF','OANDA:NZDUSD':'NZD_USD'});
const resolutions=Object.freeze({'1':'M1','5':'M5','15':'M15','30':'M30','60':'H1','240':'H4','D':'D','W':'W'});
export function createOandaFeed({env=process.env,instrument,fetcher=fetch}={}){
 requireEligible('oanda',{use:'history',instrument});
 requireEligible('oanda',{use:'stream',instrument});
 requireEligible('oanda',{use:'display',instrument});
 return createTransport({env,fetcher,authorize:(symbol,use,historyBars=1)=>{if(symbol!==instrument)throw Error('Instrument not authorized');requireEligible('oanda',{use,instrument:symbol,historyBars});}});
}
// Internal synthetic transport tests only. No real credentials or default network transport.
export function createOandaFixtureFeed({env,fetcher}={}){
 if(env?.OANDA_API_TOKEN!=='fixture-only'||env?.OANDA_ACCOUNT_ID!=='001-001-123-001'||env?.OANDA_ENVIRONMENT!=='practice'||typeof fetcher!=='function'||fetcher===globalThis.fetch)throw Error('Synthetic fixture only');
 return createTransport({env,fetcher,authorize:()=>{}});
}
function createTransport({env,fetcher,authorize}){
 const token=env.OANDA_API_TOKEN,account=env.OANDA_ACCOUNT_ID,mode=env.OANDA_ENVIRONMENT;
 if(env.OANDA_REDISTRIBUTION_AUTHORIZED!=='true'||!token||!account||!['live','practice'].includes(mode))throw new Error('Authorized OANDA feed not configured');
 if(!/^[0-9-]{1,80}$/.test(account))throw new Error('Invalid account configuration');
 const api=mode==='live'?'https://api-fxtrade.oanda.com':'https://api-fxpractice.oanda.com';
 const stream=mode==='live'?'https://stream-fxtrade.oanda.com':'https://stream-fxpractice.oanda.com';
 const headers={Authorization:'Bearer '+token,'Accept-Datetime-Format':'RFC3339'};
 function instrument(symbol){if(!Object.hasOwn(symbols,symbol))throw new Error('Unsupported OANDA symbol');return symbols[symbol];}
 async function request(url,signal){const response=await fetcher(url,{headers,signal,redirect:'error',cache:'no-store'});if(!response.ok)throw new Error('OANDA data request failed ('+response.status+')');return response;}
 async function candles(symbol,resolution,count=500,signal){
  if(!Object.hasOwn(resolutions,resolution)||!Number.isInteger(count)||count<1||count>5000)throw new Error('Invalid candle request');
  authorize(symbol,'history',count);
  const url=new URL(api+'/v3/instruments/'+instrument(symbol)+'/candles');
  url.search=new URLSearchParams({price:'M',granularity:resolutions[resolution],count:String(count)});
  const response=await request(url,signal),data=await response.json();
  if(data.instrument!==instrument(symbol)||data.granularity!==resolutions[resolution]||!Array.isArray(data.candles))throw new Error('Unexpected candle response');
  const rows=data.candles.map(c=>{
   const openTime=Date.parse(c.time),open=Number(c.mid?.o),high=Number(c.mid?.h),low=Number(c.mid?.l),close=Number(c.mid?.c),volume=Number(c.volume);
   if(!Number.isSafeInteger(openTime)||![open,high,low,close,volume].every(Number.isFinite)||low<=0||low>Math.min(open,close)||high<Math.max(open,close)||volume<0)throw new Error('Invalid provider candle');
   return {openTime,open,high,low,close,volume,complete:c.complete===true};
  });
  if(rows.some((r,i)=>i&&r.openTime<=rows[i-1].openTime))throw new Error('Unordered provider candles');
  return {symbol,resolution,mode,rows};
 }
 async function* prices(symbol,signal){
  authorize(symbol,'stream');
  const inst=instrument(symbol);
  const url=new URL(stream+'/v3/accounts/'+account+'/pricing/stream');
  url.search=new URLSearchParams({instruments:inst,snapshot:'true'});
  const response=await request(url,signal);
  if(!response.body)throw new Error('Missing OANDA stream');
  const reader=response.body.getReader(),decoder=new TextDecoder();
  let buffer='',lastTime=-Infinity;
  try{
   while(true){
    const {value,done}=await reader.read();if(done)break;
    buffer+=decoder.decode(value,{stream:true});
    if(buffer.length>1048576)throw new Error('Provider stream frame too large');
    let end;while((end=buffer.indexOf('\n'))>=0){
     const line=buffer.slice(0,end).trim();buffer=buffer.slice(end+1);if(!line)continue;
     const row=JSON.parse(line);
     if(row.type==='HEARTBEAT'){yield {type:'heartbeat',time:row.time};continue;}
     if(row.type!=='PRICE'||row.instrument!==inst||row.tradeable===false||row.status!=='tradeable')continue;
     const bid=Number(row.bids?.[0]?.price),ask=Number(row.asks?.[0]?.price),time=Date.parse(row.time);
     if(![bid,ask,time].every(Number.isFinite)||bid<=0||ask<bid||time<lastTime)continue;
     lastTime=time;yield {type:'price',symbol,time,bid,ask,mid:(bid+ask)/2,mode,originalTimestamp:row.time,providerSymbol:inst,marketState:'tradeable'};
    }
   }
   if(!signal?.aborted)throw new Error('OANDA stream disconnected');
  }finally{await reader.cancel().catch(()=>{});reader.releaseLock();}
 }
 return {candles,prices};
}

// Fixture-only common adapter, with explicit midpoint and price-count semantics.
// OANDA uses account-specific session alignment for longer candles; those are not asserted normalized here.
export function createOandaFixtureAdapter({env,fetcher,clock=Date.now}={}){
 const source=createOandaFixtureFeed({env,fetcher}),m=globalThis.PSPMarketData;
 const supported=Object.freeze({'1':60000,'5':300000,'15':900000,'30':1800000,'60':3600000});
 const caps=Object.freeze({stream:true,quote:false,history:true,catalogue:false,marketStatus:false,bidAsk:true,tradedPrice:false,tickVolume:true,actualVolume:false,timestamp:true,sequence:false,subscriptions:true,pagination:false});
 function contextFor(symbol,resolution){
  if(!Object.hasOwn(symbols,symbol))throw Error('Unsupported OANDA symbol');
  if(resolution!=null&&!Object.hasOwn(supported,resolution))throw Error('Unsupported OANDA normalized timeframe: verified session alignment required');
  return {provider:'oanda',providerSymbol:symbols[symbol],instrument:symbol,assetClass:symbol==='OANDA:XAUUSD'?'metal-cfd':'forex',resolution,priceBasis:'midpoint',sourceProvenance:'oanda-v20-fixture'};
 }
 const driver={
  async candles(symbol,resolution,count,signal){
   const response=await source.candles(symbol,resolution,count,signal),width=supported[resolution];
   return response.rows.map(c=>({...c,symbol:symbols[symbol],closeTime:c.openTime+width-1,isOpen:!c.complete,tickVolume:c.volume,actualVolume:null,volumeType:'tick',priceBasis:'midpoint',source:'oanda-v20-fixture'}));
  },
  async subscribe(symbol,{signal,onTick,onStatus}){
   const abort=new AbortController(),combined=AbortSignal.any([signal,abort.signal]);
   const it=source.prices(symbol,combined);let stopped=false;
   const task=(async()=>{try{for await(const p of it){if(stopped||combined.aborted)break;if(p.type==='heartbeat')continue;onTick({symbol:p.providerSymbol,originalTimestamp:p.originalTimestamp,bid:p.bid,ask:p.ask,marketState:p.marketState,priceProvenance:'oanda-account-quote',source:'oanda-v20-fixture'});}}catch{if(!combined.aborted)onStatus('error');}finally{if(!combined.aborted)onStatus('disconnected');}})();
   onStatus('connected');
   return async()=>{if(stopped)return;stopped=true;abort.abort();await it.return().catch(()=>{});await task;};
  }
 };
 return m.createAdapter({id:'oanda',caps,driver,contextFor,clock});
}
