// Internal host RPC; isolated fixture worker or authoritative server adapter, never a public endpoint.
import {Worker} from 'node:worker_threads';
import {requireEligible} from './provider-registry.mjs';
const methods=['load','coverage','synchronize','backupTo','metrics'];
function start(options,mode){
 const worker=new Worker(new URL('./archive-worker-thread.mjs',import.meta.url),{workerData:{...options,mode}});const pending=new Map();let id=0,closed=false,failed=null;
 function fail(e){failed=e;for(const p of pending.values()){clearTimeout(p.timer);p.reject(e);}pending.clear();}
 worker.on('message',m=>{const p=pending.get(m.id);if(!p)return;pending.delete(m.id);clearTimeout(p.timer);if(m.error)p.reject(Error(m.error));else p.resolve(m.value);});
 worker.on('error',fail);worker.on('exit',code=>{if(!closed)fail(Error('Archive worker exited '+code));});
 function call(method,args){if(closed||failed)return Promise.reject(failed??Error('Archive worker closed'));if(pending.size>=32)return Promise.reject(Error('Archive worker queue full'));
  const token=++id;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pending.delete(token);reject(Error('Archive worker request timeout'));},60000);pending.set(token,{resolve,reject,timer});worker.postMessage({id:token,method,args});});
 }
 const api=Object.fromEntries(methods.map(method=>[method,(...args)=>call(method,args)]));
 api.synchronize=(c,{signal,force=false,range=null}={})=>{if(signal?.aborted)return Promise.reject(Error('History cancelled'));const work=call('synchronize',[c,{force,range}]);if(!signal)return work;return new Promise((resolve,reject)=>{const abort=()=>reject(Error('History cancelled'));signal.addEventListener('abort',abort,{once:true});work.then(resolve,reject).finally(()=>signal.removeEventListener('abort',abort));});};
 api.close=async()=>{if(closed)return;try{await call('close',[]);}finally{closed=true;await worker.terminate();fail(Error('Archive worker closed'));}};
 return Object.freeze(api);
}
export function createFixtureArchiveWorker(options){if(!Array.isArray(options.series)||options.series.some(c=>!c.provider.startsWith('fixture-')))throw Error('Fixture archive cannot retain real provider data');return start(options,'fixture');}
export function createHistoryArchiveWorker(options){for(const c of options.series??[])for(const use of ['history','storage','cache','display'])requireEligible(c.provider,{use,instrument:c.instrument});if(!options.series?.length)throw Error('Historical retention permission required');return start(options,'registry');}
