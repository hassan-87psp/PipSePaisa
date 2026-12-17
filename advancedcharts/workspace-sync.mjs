// Chart settings of one account: tool looks, layouts, watchlists and the pane grid. They are kept in this browser and, when the
// database offers it, in the account's own row, so the next sign-in finds them on any device. Row security admits only that account.
import {preferenceKey,validatePreferences} from './owner-preferences.mjs?v=51-integrated';
export const WORKSPACE_LIMIT=262144;
export function createWorkspaceSync({client,owner,storage,shellKey,isCurrent,delay=1500,onState=()=>{}}){
 const places={main:preferenceKey(owner),...Object.fromEntries([2,3,4].map(n=>['pane'+n,preferenceKey(owner+'-pane-'+n)])),shell:shellKey},mark='psp-chart-workspace-sync-v1:'+owner;let timer=null,closed=false,available=true,running=Promise.resolve();
 const live=()=>!closed&&isCurrent(),read=k=>{try{const v=JSON.parse(storage.getItem(k)??'null');return v&&typeof v==='object'&&!Array.isArray(v)?v:null;}catch{return null;}},write=(k,v)=>{try{storage.setItem(k,JSON.stringify(v));return true;}catch{return false;}};
 const clean=(name,v)=>name==='shell'?{grid:[1,2,4].includes(v.grid)?v.grid:1,sync:v.sync===true}:{...validatePreferences(v),countdownShown:true};
 function collect(){const data={};for(const [name,k] of Object.entries(places)){const v=read(k);if(v)try{data[name]=clean(name,v);}catch{/* an unreadable part stays in this browser only */}}return data;}
 async function push(){
  clearTimeout(timer);timer=null;if(!live()||!available)return false;const data=collect(),text=JSON.stringify(data);if(!Object.keys(data).length||text.length>WORKSPACE_LIMIT)return false;
  const {data:row,error}=await client.from('psp_chart_workspaces').upsert({user_id:owner,data},{onConflict:'user_id'}).select('updated_at').single();if(!live())return false;if(error||!row){onState('local');return false;}
  // A change made while this was travelling stays marked and is sent next.
  if(JSON.stringify(collect())===text)write(mark,{at:row.updated_at});else changed();onState('saved');return true;
 }
 const queued=()=>running=running.then(push,push).catch(()=>false);
 function changed(){if(closed)return;write(mark,{...read(mark),dirty:true});if(!available)return;clearTimeout(timer);timer=setTimeout(()=>void queued(),delay);}
 // Runs before the chart asks for its settings. Unsent changes of this browser win; otherwise the account's row does.
 async function pull(wait=2500){
  let late;try{const answer=await Promise.race([client.from('psp_chart_workspaces').select('data,updated_at').eq('user_id',owner).maybeSingle(),new Promise(r=>{late=setTimeout(()=>r(null),wait);})]);if(!live())return 'closed';if(!answer){available=false;return 'late';}if(answer.error){available=false;onState('local');return 'unavailable';}
   const row=answer.data,local=read(mark);if(!row||local?.dirty){void queued();return row?'kept':'first';}if(row.updated_at===local?.at)return 'same';
   const data=row.data&&typeof row.data==='object'?row.data:{};for(const [name,k] of Object.entries(places))if(data[name]&&typeof data[name]==='object')try{write(k,clean(name,data[name]));}catch{/* keep the local part */}
   write(mark,{at:row.updated_at});return 'restored';
  }catch{available=false;return 'unavailable';}finally{clearTimeout(late);}
 }
 return {pull,changed,flush:()=>timer===null?running:queued(),close(){closed=true;clearTimeout(timer);}};
}
