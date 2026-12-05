// Synthetic adapter instances; never imported by public assets.
import {marketData as m} from './provider-adapter.mjs';
export const parallel=globalThis.PSPParallelMarket;
export const fixtureIds=['fixture-a','fixture-b','fixture-c'];
export function controlled(id,{delay=0,fail=null,clock=Date.now,rest=null}={}){
 const stats={starts:0,stops:0,active:0,callbacks:null,changes:[],requests:0};
 const driver={async subscribe(symbol,cb){stats.starts++;stats.callbacks=cb;
  if(delay)await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{cb.signal.removeEventListener('abort',abort);resolve();},delay);function abort(){clearTimeout(timer);reject(Error('Cancelled'));}cb.signal.addEventListener('abort',abort,{once:true});if(cb.signal.aborted)abort();});
  if(cb.signal.aborted)throw Error('Cancelled');if(fail)throw fail;stats.active++;cb.onStatus('connected');let stopped=false;
  const stop=async()=>{if(stopped)return;stopped=true;stats.active--;stats.stops++;};stop.setResolutions=async values=>stats.changes.push([...values]);return stop;
 },async latest(symbol,signal){stats.requests++;if(rest)return rest(symbol,signal);return {symbol,originalTimestamp:clock(),timestampUnit:'milliseconds',bid:1,ask:2,marketState:'open'};},async candles(){throw Error('No fixture history');},async active(){return [{symbol:'FIXTURE'}];}};
 const caps={...m.biquoteCapabilities,history:false};
 const contextFor=(symbol,resolution)=>{if(!['FIXTURE','SECOND'].includes(symbol))throw Error('Unsupported symbol');return {provider:id,instrument:id.toUpperCase()+':'+symbol,providerSymbol:symbol,assetClass:'synthetic',resolution,priceBasis:'provider-ohlc'};};
 const adapter=m.createAdapter({id,caps,driver,contextFor,clock,maxSubscriptions:2});
 function emit(sequence,overrides={}){stats.callbacks?.onTick({symbol:'FIXTURE',originalTimestamp:clock(),timestampUnit:'milliseconds',bid:1+sequence/100000,ask:2+sequence/100000,sequence,...overrides});}
 return {adapter,stats,emit,status:v=>stats.callbacks?.onStatus(v),resync:()=>stats.callbacks?.onResync()};
}
export function fixtureManager(config={},limits={}){
 const entries=new Map(fixtureIds.map(id=>[id,controlled(id,config[id])]));
 const defs=fixtureIds.map(id=>({id,maxConnections:1,requestsPerMinute:120,resolve:symbol=>['FIXTURE','SECOND'].includes(symbol)?{instrument:id.toUpperCase()+':'+symbol,providerSymbol:symbol}:null}));
 const manager=parallel.createManager({definitions:defs,create:id=>entries.get(id).adapter,authorize:id=>{if(!entries.has(id))throw Error('Ineligible');},limits});
 return {manager,entries};
}
