// Generated from drawing-store, drawing-port, drawing-frame-bridge and cloud-drawing-session. Child-only, no credentials.
(()=>{'use strict';
const kinds=new Set(['trendline','rectangle','fibonacci','horizontal']);
const resolutions=new Set(['1','5','15','30','60','240','D']);
function drawingStyle(value){
 if(value==null)return undefined;
 if(typeof value!=='object'||Array.isArray(value))throw Error('Invalid drawing style');
 const color=v=>/^#[0-9a-fA-F]{6}$/.test(v||'')?v:undefined;
 return {fillColor:color(value.fillColor),opacity:Number.isFinite(value.opacity)?Math.max(0,Math.min(1,value.opacity)):.12,borderWidth:[1,2,3,4].includes(value.borderWidth)?value.borderWidth:1,borderStyle:['solid','dashed','dotted'].includes(value.borderStyle)?value.borderStyle:'solid',extension:['none','left','right','both'].includes(value.extension)?value.extension:'none',text:typeof value.text==='string'?value.text.slice(0,120):'',locked:value.locked===true,hidden:value.hidden===true};
}
function point(p){if(!p||!Number.isSafeInteger(p.time)||p.time<=0||!Number.isFinite(p.price)||p.price<=0)throw new Error('Invalid drawing point');return {time:p.time,price:p.price};}
function validateDrawings(rows){
 if(!Array.isArray(rows)||rows.length>200)throw new Error('Drawing limit exceeded');
 const ids=new Set();
 return rows.map(row=>{
  if(!row||typeof row.id!=='string'||!/^[a-zA-Z0-9-]{1,80}$/.test(row.id)||ids.has(row.id)||!kinds.has(row.kind))throw new Error('Invalid drawing');
  ids.add(row.id);
  if(!Array.isArray(row.points)||row.points.length!==(row.kind==='horizontal'?1:2))throw new Error('Invalid drawing anchors');
  return {id:row.id,kind:row.kind,points:row.points.map(point),color:/^#[0-9a-fA-F]{6}$/.test(row.color||'')?row.color:'#f59e0b',...(row.style==null?{}:{style:drawingStyle(row.style)})};
 });
}

const intervals=new Set(['1','5','15','30','60','240','D']);
function key(m){
 if(typeof m.symbol!=='string'||!/^[A-Z0-9._-]{1,32}$/.test(m.symbol)||!intervals.has(m.resolution))throw Error('Invalid chart key');
 return [m.symbol,m.resolution];
}

function createDrawingPortClient(port,{timeoutMs=15000}={}){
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

function connectDrawingFrame({windowObject=window,timeoutMs=10000}={}){
 const nonce=new URLSearchParams(windowObject.location.hash.slice(1)).get('drawing');
 if(!nonce||windowObject.parent===windowObject)return Promise.reject(Error('Cloud drawing connection unavailable'));
 const origin=windowObject.location.origin;
 return new Promise((resolve,reject)=>{
  const cleanup=()=>{clearTimeout(timer);windowObject.removeEventListener('message',receive);};
  const timer=setTimeout(()=>{cleanup();reject(Error('Cloud drawing connection timed out'));},timeoutMs);
  function receive(e){
   if(e.source!==windowObject.parent||e.origin!==origin||e.data?.type!=='psp-drawing-connect'||e.data?.nonce!==nonce||e.ports?.length!==1)return;
   cleanup();resolve(createDrawingPortClient(e.ports[0]));
  }
  windowObject.addEventListener('message',receive);
  windowObject.parent.postMessage({type:'psp-drawing-ready',nonce},origin);
 });
}

function createCloudDrawingSession({client,onStatus=()=>{}}){
 let generation=0,active=null,closed=false,queue=Promise.resolve();
 const books=new Map();
 function status(s,value){if(!closed&&active===s)onStatus(value);}
 async function open(symbol,resolution){
  if(closed)throw Error('Drawing session closed');
  const request=++generation,key=JSON.stringify([symbol,resolution]);
  const entry=books.get(key)||{key,symbol,resolution,rows:[],dirty:false,ready:false};
  books.set(key,entry);active=entry;entry.ready=false;status(entry,'Loading drawings');
  await queue;
  if(closed||request!==generation)return [];
  try{
   if(!entry.dirty)entry.rows=validateDrawings(await client.load(symbol,resolution));
   if(closed||request!==generation)return [];
   entry.ready=true;status(entry,entry.dirty?'Unsaved drawings':'Cloud saved');
   return validateDrawings(entry.rows);
  }catch(e){status(entry,'Drawing load failed');throw e;}
 }
 function replace(rows){
  const entry=active;
  if(closed||!entry?.ready)return Promise.reject(Error('Drawings not ready'));
  const snapshot=validateDrawings(rows);
  entry.rows=snapshot;entry.dirty=true;status(entry,'Saving drawings');
  const version=(entry.version||0)+1;entry.version=version;
  const job=queue.then(async()=>{
   if(closed)throw Error('Drawing session closed');
   await client.save(entry.symbol,entry.resolution,snapshot);
   if(entry.version===version){entry.dirty=false;status(entry,'Cloud saved');}
  });
  queue=job.catch(()=>{if(entry.version===version){entry.dirty=true;status(entry,'Unsaved drawings');}});
  return job;
 }
 function retry(){return active?.dirty?replace(active.rows):Promise.resolve();}
 function rows(){return validateDrawings(active?.rows||[]);}
 function close(){closed=true;generation++;active=null;books.clear();client.close();}
 return {open,replace,retry,rows,ready:()=>!!active?.ready&&!closed,flush:()=>queue,close};
}

window.PSPCloudDrawings=Object.freeze({connectDrawingFrame,createCloudDrawingSession});
})();
