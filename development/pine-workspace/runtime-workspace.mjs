// Authenticated private editor bridge. Source is only sent to the nonce-bound sandbox.
import {createPrivatePineStore} from './private-store.mjs?v=2-revision';
import {mountPineEditor} from './editor.mjs?v=6-compile';
export async function mountPrivatePineRuntime(root,{client,owner,isCurrent,requestPine}){
 const store=createPrivatePineStore(client),records=new Map();let closed=false,unmount,subscription;
 async function guard(){if(closed||!isCurrent()||await store.identity()!==owner||closed||!isCurrent())throw Error('Account changed.');}
 async function request(op,row){await guard();const result=await requestPine(op,row);await guard();return result;}
 function fields(row){return {id:row.id,name:row.name,source:row.source,display_settings:row.display_settings,input_overrides:row.input_overrides};}
 async function write(draft,enabled){await guard();const previous=draft.id?records.get(draft.id):null;if(draft.id&&!previous)throw Error('Script not found.');const row=await store.save({...draft,enabled},owner,previous?.updated_at);await guard();records.set(row.id,row);return row;}
 const workspace={
  async load(){await guard();const rows=await store.list(owner);await guard();records.clear();for(const row of rows)records.set(row.id,row);return rows;},
  async validateDraft(draft){return request('validate',draft);},
  async backtestDraft(draft){return request('backtest',draft);},
  async save(draft,{activate=false}={}){const enabled=activate||records.get(draft.id)?.enabled===true;if(enabled){const report=await request('validate',draft);if(report.kind==='strategy')throw Error('Use Strategy Tester to evaluate strategies.');if(!report.plots)throw Error('Add to Chart requires at least one numeric plot.');}const previous=draft.id?records.get(draft.id):null;const row=await write(draft,enabled);if(enabled){try{const result=await request('apply',row);row.runtime_title=result.title;}catch(e){try{if(previous?.enabled){const restored=await write(fields(previous),true);const result=await request('apply',restored);restored.runtime_title=result.title;}else{await write(fields(row),false);await request('remove',{id:row.id});}}catch{throw Error('Indicator update failed and restoration needs review. Reopen the editor.');}throw e;}}return row;},
  async duplicate(id){const r=records.get(id);if(!r)throw Error('Script not found.');return write({...fields(r),id:undefined,name:r.name.slice(0,113)+' (copy)'},false);},
  async hide(id){const r=records.get(id);if(!r)throw Error('Script not found.');await write(fields(r),false);await request('remove',{id});},
  async remove(id){await guard();const r=records.get(id);if(!r)throw Error('Script not found.');await store.remove(id,owner,r.updated_at);await guard();records.delete(id);await request('remove',{id});},
  async restore(){const failures=[];for(const row of records.values())if(row.enabled){try{const result=await request('apply',row);row.runtime_title=result.title;}catch{failures.push(row.id);}}return failures;},
  dispose(){closed=true;records.clear();subscription?.unsubscribe();}
 };
 const rows=await workspace.load();await guard();
 const dispose=()=>{if(closed)return;unmount?.();workspace.dispose();root.replaceChildren();};
 subscription=client.auth.onAuthStateChange?.((_e,s)=>{if(!s?.user||s.user.id!==owner||s.user.is_anonymous)dispose();})?.data?.subscription;
 if(!isCurrent()){dispose();throw Error('Account changed.');}
 unmount=mountPineEditor(root,{workspace,getCandles:async()=>[],storageOnly:false,restoreOnMount:true,initialRecords:rows});
 return dispose;
}
