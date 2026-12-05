// Keeps the chart's last acknowledged state distinct from unsaved in-memory edits.
import {validateDrawings} from './drawing-store.mjs';
export function createCloudDrawingSession({client,onStatus=()=>{}}){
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
