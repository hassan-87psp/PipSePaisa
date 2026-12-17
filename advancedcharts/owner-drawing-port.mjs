// Internal release candidate: parent retains Supabase credentials; isolated chart gets drawing data only.
// Never give this port to arbitrary Pine/runtime code. Attach only to verified chart iframe.
import {validateDrawings} from './owner-drawing-store.mjs?v=17-position-tools';
const intervals=new Set(['1','5','15','30','60','240','D']);
function key(m){
 if(typeof m.symbol!=='string'||!/^[A-Z0-9._-]{1,32}$/.test(m.symbol)||!intervals.has(m.resolution))throw Error('Invalid chart key');
 return [m.symbol,m.resolution];
}
export async function bindDrawingPort({port,store,owner,isCurrent=()=>true}){
 if(!owner||await store.identity()!==owner||!isCurrent())throw Error('Account changed');
 let closed=false,pending=0,lastId=0,queue=Promise.resolve(),unsubscribe=null;
 function close(){if(closed)return;closed=true;unsubscribe?.();port.onmessage=null;port.close();}
 async function guard(){if(closed||!isCurrent()||await store.identity()!==owner||closed||!isCurrent())throw Error('Account changed');}
 function send(data){if(!closed&&isCurrent())port.postMessage(data);}
 port.onmessage=({data:m})=>{
  if(closed||!m||!Number.isSafeInteger(m.id)||m.id<=lastId||m.id>Number.MAX_SAFE_INTEGER-1||pending>=16){close();return;}
  lastId=m.id;pending++;
  queue=queue.then(async()=>{
   await guard();const [symbol,resolution]=key(m);
   if(m.op==='load'){
    const rows=validateDrawings(await store.load(symbol,resolution));
    await guard();send({id:m.id,ok:true,rows});
   }else if(m.op==='save'){
    const rows=validateDrawings(m.rows);
    await guard();await store.save(symbol,resolution,rows,owner);await guard();
    send({id:m.id,ok:true});
   }else{throw Error('Invalid operation');}
  }).catch(()=>{send({id:m.id,ok:false,error:'Drawing request failed'});}).finally(()=>pending--);
 };
 unsubscribe=store.subscribe?.((symbol,resolution)=>send({type:'drawing-changed',symbol,resolution}));
 port.start?.();
 return {flush:()=>queue,close};
}
export function createDrawingPortClient(port,{timeoutMs=15000}={}){
 let id=0,closed=false;const pending=new Map();
 port.onmessage=({data:m})=>{
  const p=pending.get(m?.id);if(!p)return;
  clearTimeout(p.timer);pending.delete(m.id);
  if(m.ok===true){try{p.resolve(p.op==='load'?validateDrawings(m.rows):undefined);}catch(e){p.reject(e);}}
  else p.reject(Error('Drawing request failed'));
 };
 port.start?.();
 function call(op,symbol,resolution,rows){
  if(closed||pending.size>=16)return Promise.reject(Error('Drawing connection unavailable'));
  key({symbol,resolution});
  const request=++id;
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{pending.delete(request);reject(Error('Drawing request timed out'));},timeoutMs);
   pending.set(request,{op,resolve,reject,timer});
   try{port.postMessage({id:request,op,symbol,resolution,...(op==='save'?{rows:validateDrawings(rows)}:{})});}
   catch(e){clearTimeout(timer);pending.delete(request);reject(e);}
  });
 }
 function close(){if(closed)return;closed=true;port.onmessage=null;for(const p of pending.values()){clearTimeout(p.timer);p.reject(Error('Drawing connection closed'));}pending.clear();port.close();}
 return {load:(s,r)=>call('load',s,r),save:(s,r,rows)=>call('save',s,r,rows),close};
}

/* One authenticated parent serializes durable writes across its panes.
 * Stale whole-book writes are rejected, never silently overwrite another pane. */
export function createDrawingCoordinator({store,owner,isCurrent}){
 const books=new Map(),listeners=new Set();let queue=Promise.resolve(),closed=false;
 const guard=async()=>{if(closed||!isCurrent()||await store.identity()!==owner||closed||!isCurrent())throw Error('Account changed');};
 function run(fn){const job=queue.then(async()=>{await guard();return fn();});queue=job.catch(()=>{});return job;}
 function connect(){
  const versions=new Map();let listener=null,disposed=false;
  return {identity:()=>store.identity(),load:(symbol,resolution)=>run(async()=>{
   if(disposed)throw Error('Pane closed');const k=JSON.stringify([symbol,resolution]);
   const rows=validateDrawings(await store.load(symbol,resolution));await guard();
   const old=books.get(k),revision=old&&JSON.stringify(old.rows)===JSON.stringify(rows)?old.revision:(old?.revision??0)+1;
   books.set(k,{rows,revision});versions.set(k,revision);return rows;
  }),save:(symbol,resolution,rows,expectedOwner)=>run(async()=>{
   if(disposed||expectedOwner!==owner)throw Error('Account changed');const k=JSON.stringify([symbol,resolution]),old=books.get(k);
   if(!old||versions.get(k)!==old.revision)throw Error('Drawing changed in another pane');
   const latest=validateDrawings(await store.load(symbol,resolution));await guard();
   if(JSON.stringify(latest)!==JSON.stringify(old.rows)){books.set(k,{rows:latest,revision:old.revision+1});for(const l of listeners)l(symbol,resolution);throw Error('Drawing changed outside pane');}
   const safe=validateDrawings(rows);await store.save(symbol,resolution,safe,owner);await guard();
   const revision=old.revision+1;books.set(k,{rows:safe,revision});versions.set(k,revision);
   for(const l of listeners)if(l!==listener)l(symbol,resolution);
  }),subscribe(fn){listener=fn;listeners.add(fn);return ()=>{disposed=true;listeners.delete(fn);};}};
 }
 return {connect,close(){closed=true;listeners.clear();books.clear();}};
}
