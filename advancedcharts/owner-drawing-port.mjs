// Internal release candidate: parent retains Supabase credentials; isolated chart gets drawing data only.
// Never give this port to arbitrary Pine/runtime code. Attach only to verified chart iframe.
import {validateDrawings} from './owner-drawing-store.mjs';
const intervals=new Set(['1','5','15','30','60','240','D']);
function key(m){
 if(typeof m.symbol!=='string'||!/^[A-Z0-9._-]{1,32}$/.test(m.symbol)||!intervals.has(m.resolution))throw Error('Invalid chart key');
 return [m.symbol,m.resolution];
}
export async function bindDrawingPort({port,store,owner,isCurrent=()=>true}){
 if(!owner||await store.identity()!==owner||!isCurrent())throw Error('Account changed');
 let closed=false,pending=0,lastId=0,queue=Promise.resolve();
 function close(){if(closed)return;closed=true;port.onmessage=null;port.close();}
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
