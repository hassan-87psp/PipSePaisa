// Storage-only production release. No compiler, eval, runtime, chart port or market-data access.
import {createPrivatePineStore} from './private-store.mjs';
import {mountPineEditor} from './editor.mjs?v=3-gated-action';
export async function mountPrivateScriptStorage(root,{client,owner,isCurrent}){
 const store=createPrivatePineStore(client);
 let closed=false,unmount,subscription;const records=new Map();
 async function guard(){if(closed||!isCurrent()||await store.identity()!==owner||closed||!isCurrent())throw Error('Account changed.');}
 function dispose(){if(closed)return;closed=true;subscription?.unsubscribe();records.clear();unmount?.();root.replaceChildren();}
 await guard();
 const workspace={
  async load(){await guard();const rows=await store.list();await guard();records.clear();for(const r of rows)records.set(r.id,r);return rows.map(r=>({...r,enabled:false}));},
  async save(draft){await guard();if(draft.id&&!records.has(draft.id))throw Error('Script not found.');const row=await store.save({...draft,enabled:false},owner);await guard();records.set(row.id,row);return row;},
  async duplicate(id){await guard();const r=records.get(id);if(!r)throw Error('Script not found.');return workspace.save({name:r.name.slice(0,113)+' (copy)',source:r.source,display_settings:r.display_settings,input_overrides:r.input_overrides});},
  async remove(id){await guard();if(!records.has(id))throw Error('Script not found.');await store.remove(id,owner);await guard();records.delete(id);},
  dispose(){closed=true;records.clear();subscription?.unsubscribe();}
 };
 const rows=await workspace.load();await guard();
 subscription=client.auth.onAuthStateChange?.((_event,session)=>{if(!session?.user||session.user.id!==owner||session.user.is_anonymous)dispose();})?.data?.subscription;
 if(closed||!isCurrent()){subscription?.unsubscribe();throw Error('Account changed.');}
 unmount=mountPineEditor(root,{workspace,storageOnly:true,restoreOnMount:false,initialRecords:rows});
 return dispose;
}
