const kinds=new Set(['trendline','rectangle','fibonacci','horizontal']);
const resolutions=new Set(['1','5','15','30','60','240','D']);
function point(p){if(!p||!Number.isSafeInteger(p.time)||p.time<=0||!Number.isFinite(p.price)||p.price<=0)throw new Error('Invalid drawing point');return {time:p.time,price:p.price};}
export function validateDrawings(rows){
 if(!Array.isArray(rows)||rows.length>200)throw new Error('Drawing limit exceeded');
 const ids=new Set();
 return rows.map(row=>{
  if(!row||typeof row.id!=='string'||!/^[a-zA-Z0-9-]{1,80}$/.test(row.id)||ids.has(row.id)||!kinds.has(row.kind))throw new Error('Invalid drawing');
  ids.add(row.id);
  if(!Array.isArray(row.points)||row.points.length!==(row.kind==='horizontal'?1:2))throw new Error('Invalid drawing anchors');
  return {id:row.id,kind:row.kind,points:row.points.map(point),color:/^#[0-9a-fA-F]{6}$/.test(row.color||'')?row.color:'#f59e0b'};
 });
}
export function createDrawingStore(client){
 async function identity(){const {data,error}=await client.auth.getUser();if(error||!data?.user?.id||data.user.is_anonymous)throw new Error('Sign in required');return data.user.id;}
 function key(symbol,resolution){if(!/^[A-Z0-9._-]{1,32}$/.test(symbol)||!resolutions.has(resolution))throw new Error('Invalid chart key');return {symbol,resolution};}
 async function load(symbol,resolution){
  const fields=key(symbol,resolution),uid=await identity();
  const {data,error}=await client.from('psp_private_chart_drawings').select('drawings').eq('user_id',uid).eq('symbol',fields.symbol).eq('resolution',fields.resolution).maybeSingle();
  if(error)throw new Error('Drawing load failed');if(await identity()!==uid)throw new Error('Account changed');return validateDrawings(data?.drawings||[]);
 }
 async function save(symbol,resolution,drawings,expectedOwner){
  const fields=key(symbol,resolution),uid=await identity();if(uid!==expectedOwner)throw new Error('Account changed');
  const {error}=await client.from('psp_private_chart_drawings').upsert({...fields,user_id:uid,drawings:validateDrawings(drawings),updated_at:new Date().toISOString()},{onConflict:'user_id,symbol,resolution'});
  if(error)throw new Error('Drawing save failed');if(await identity()!==uid)throw new Error('Account changed');
 }
 return {identity,load,save};
}
export function createDrawingWorkspace({store,render,onStatus=()=>{}}){
 let active=null,closed=false,epoch=0,transitioning=false;
 async function open(symbol,resolution){
  const request=++epoch;transitioning=true;const previous=active;
  // Do not silently discard queued saves when the same owner changes timeframe.
  if(previous){await previous.queue;if(closed||request!==epoch)return;if(previous.failed){transitioning=false;onStatus('unsaved');throw new Error('Previous chart has unsaved drawings');}}
  active=null;render([]);onStatus('loading');
  const owner=await store.identity(),rows=await store.load(symbol,resolution);
  if(closed||request!==epoch)return;
  if(await store.identity()!==owner)throw new Error('Account changed');
  if(closed||request!==epoch)return;
  active={symbol,resolution,owner,rows,queue:Promise.resolve(),failed:false};transitioning=false;render(rows);onStatus('saved');
 }
 async function replace(rows){
  if(closed||!active||transitioning)throw new Error('Drawing workspace not ready');
  const s=active;const next=validateDrawings(rows);s.rows=next;render(next);onStatus('saving');
  const job=s.queue.then(async()=>{
   if(closed||active!==s)throw new Error('Workspace changed before save');
   if(await store.identity()!==s.owner)throw new Error('Account changed');
   if(closed||active!==s)throw new Error('Workspace changed before save');
   await store.save(s.symbol,s.resolution,next,s.owner);s.failed=false;
   if(!closed&&active===s)onStatus('saved');
  });
  s.queue=job.catch(()=>{s.failed=true;if(!closed&&active===s)onStatus('unsaved');});
  return job;
 }
 async function flush(){const s=active;if(!s)return;await s.queue;if(s.failed)throw new Error('Drawing save failed');}
 function rows(){return validateDrawings(active?.rows||[]);}
 function dispose(){closed=true;epoch++;active=null;render([]);}
 return {open,replace,rows,flush,dispose};
}
