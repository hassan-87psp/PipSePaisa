// Authenticated private editor bridge. Source is only sent to the nonce-bound sandbox.
import {createPrivatePineStore} from './private-store.mjs?v=3-complete';
import {mountPineEditor} from './editor.mjs?v=13-library';
import {createPineAlerts} from './pine-alerts.mjs?v=1';
const drawable=report=>report.kind==='strategy'?!!report.outputs:report.outputs?Object.values(report.outputs).some(n=>n>0):report.plots>0;
export async function mountPrivatePineRuntime(root,{client,owner,isCurrent,requestPine}){
 const store=createPrivatePineStore(client),records=new Map(),alerts=createPineAlerts(owner);let closed=false,unmount,subscription;
 // Alert rules are local browser settings; only validated style and input values are stored with the script.
 const runnable=row=>({...row,display_settings:{...row.display_settings,alerts:alerts.rules(row.id)}});
 async function guard(){if(closed||!isCurrent()||await store.identity()!==owner||closed||!isCurrent())throw Error('Account changed.');}
 async function request(op,row){await guard();const result=await requestPine(op,row);await guard();return result;}
 function fields(row){return {id:row.id,name:row.name,source:row.source,display_settings:row.display_settings,input_overrides:row.input_overrides};}
 async function write(draft,enabled){await guard();const previous=draft.id?records.get(draft.id):null;if(draft.id&&!previous)throw Error('Script not found.');const row=await store.save({...draft,enabled},owner,previous?.updated_at);await guard();records.set(row.id,row);return row;}
 const workspace={
  async load(){await guard();const rows=await store.list(owner);await guard();records.clear();for(const row of rows)records.set(row.id,row);return rows;},
  alerts,drawable,
  async describeDraft(source){return request('describe',{source});},
  async inventory(){return request('inventory',{});},
  async setAlert(id,title,mode){await guard();const r=records.get(id);if(!r)throw Error('Save the script before creating an alert.');alerts.setRule(id,title,mode);if(r.enabled)await request('alerts',runnable(r));},
  async validateDraft(draft){return request('validate',draft);},
  async backtestDraft(draft){return request('backtest',draft);},
  async save(draft,{activate=false}={}){const enabled=activate||records.get(draft.id)?.enabled===true;if(enabled){const report=await request('validate',draft);if(!drawable(report))throw Error('This script has no chart output to add.');}const previous=draft.id?records.get(draft.id):null;const row=await write(draft,enabled);if(enabled){try{const result=await request('apply',runnable(row));row.runtime_title=result.title;}catch(e){try{if(previous?.enabled){const restored=await write(fields(previous),true);const result=await request('apply',runnable(restored));restored.runtime_title=result.title;}else{await write(fields(row),false);await request('remove',{id:row.id});}}catch{throw Error('Indicator update failed and restoration needs review. Reopen the editor.');}throw e;}}return row;},
  async duplicate(id){const r=records.get(id);if(!r)throw Error('Script not found.');return write({...fields(r),id:undefined,name:r.name.slice(0,113)+' (copy)'},false);},
  async hide(id){const r=records.get(id);if(!r)throw Error('Script not found.');await write(fields(r),false);await request('remove',{id});},
  async remove(id){await guard();const r=records.get(id);if(!r)throw Error('Script not found.');await store.remove(id,owner,r.updated_at);await guard();records.delete(id);alerts.forget(id);await request('remove',{id});},
  async restore(){const failures=[];for(const row of records.values())if(row.enabled){try{const result=await request('apply',runnable(row));row.runtime_title=result.title;}catch{failures.push(row.id);}}return failures;},
  dispose(){closed=true;records.clear();subscription?.unsubscribe();}
 };
 const rows=await workspace.load();await guard();
 const dispose=()=>{if(closed)return;unmount?.();workspace.dispose();root.replaceChildren();};
 subscription=client.auth.onAuthStateChange?.((_e,s)=>{if(!s?.user||s.user.id!==owner||s.user.is_anonymous)dispose();})?.data?.subscription;
 if(!isCurrent()){dispose();throw Error('Account changed.');}
 unmount=mountPineEditor(root,{workspace,getCandles:async()=>[],storageOnly:false,restoreOnMount:true,initialRecords:rows});
 return dispose;
}
