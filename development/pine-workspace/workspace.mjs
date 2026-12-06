import {validatePineOutput} from './pine-output.mjs';
// Prototype only. Requires a licensed, isolated runtime and a controllable chart.
export function createPrivatePineWorkspace({store,runtime,chart,prepareSnapshot}) {
  let epoch=0,disposed=false,owner=null,scripts=new Map(),layers=new Map(),revisions=new Map(),fingerprints=new Map(),mutations=new Map(),running=new Map(),writes=Promise.resolve();
  function ensure(){if(disposed)throw new Error('Workspace closed.');}
  function clearLayer(id){fingerprints.delete(id);const layer=layers.get(id);if(layer){chart.remove(layer);layers.delete(id);}}
  function bump(id){const n=(revisions.get(id)||0)+1;revisions.set(id,n);return n;}
  function guard(request,id,revision){if(disposed||request!==epoch||(id&&revision!==revisions.get(id)))throw new Error('Workspace changed.');}
  async function checkOwner(){ensure();const expected=owner,actual=await store.identity();if(disposed||!expected||actual!==expected||owner!==expected){dispose();throw new Error('Account changed.');}}
  async function confirmCommittedOwner(expected){await checkOwner();if(owner!==expected)throw Error('Account changed.');}
  function write(fn){const pending=writes.then(fn);writes=pending.catch(()=>{});return pending;}
  function mutation(id,fn){
    if(!id)return write(fn);
    const token={};mutations.set(id,token);
    return write(fn).finally(()=>{if(mutations.get(id)===token)mutations.delete(id);});
  }
  function fingerprint(candles){return JSON.stringify(candles.map(c=>[c.openTime,c.closeTime,c.open,c.high,c.low,c.close,c.volume,c.isOpen]));}
  async function load(){
    ensure();const request=++epoch;
    for(const id of layers.keys())clearLayer(id);
    scripts.clear();owner=null;
    const uid=await store.identity();const records=await store.list();
    guard(request);if(await store.identity()!==uid){dispose();throw new Error('Account changed.');}
    guard(request);owner=uid;scripts=new Map(records.map(row=>[row.id,row]));return records;
  }
  async function validateDraft(draft,candles){
    ensure();const request=epoch;await checkOwner();guard(request);
    if(typeof draft.source!=='string'||new TextEncoder().encode(draft.source).length>262144)throw Error('Invalid Pine source');
    if(!Array.isArray(candles)||!candles.length||candles.length>5000)throw Error('Invalid candle window');
    const snapshot=prepareSnapshot?await prepareSnapshot({source:draft.source,candles,inputOverrides:draft.input_overrides||{}}):undefined;
    guard(request);await checkOwner();guard(request);
    const result=await runtime.run({source:draft.source,candles,inputOverrides:draft.input_overrides||{},...(snapshot?{snapshot}:{})});
    guard(request);await checkOwner();guard(request);
    return validatePineOutput(result,candles);
  }
  async function save(draft,{candles,activate=false}={}){
    ensure();const request=epoch;
    if(draft.id&&!scripts.has(draft.id))throw new Error('Indicator not found in your workspace.');
    const previous=draft.id?scripts.get(draft.id):null;
    const enabled=activate||previous?.enabled===true;
    if(enabled&&(!Array.isArray(candles)||!candles.length||candles.length>5000))throw Error('Load chart history before changing an active indicator.');
    if(draft.id&&mutations.has(draft.id))throw Error('Indicator change in progress.');
    const revision=draft.id?bump(draft.id):undefined;
    return mutation(draft.id,async()=>{
      const check=()=>guard(request,draft.id,revision);
      check();await checkOwner();check();
      let layer=null,calculationKey=null;
      try{
        if(enabled){
          const snapshot=prepareSnapshot?await prepareSnapshot({source:draft.source,candles,inputOverrides:draft.input_overrides||{}}):undefined;
          check();await checkOwner();check();
          const plots=await runtime.run({source:draft.source,candles,inputOverrides:draft.input_overrides||{},...(snapshot?{snapshot}:{})});
          check();await checkOwner();check();
          const safe=validatePineOutput(plots,candles);
          calculationKey=snapshot?JSON.stringify([fingerprint(candles),snapshot]):fingerprint(candles);
          // Validate real rendering before committing replacement storage.
          layer=chart.add(draft.id||'pending-new',safe,draft.display_settings);
        }
        check();await checkOwner();check();
        const row=await store.save({...draft,enabled},owner);
        // A chart switch after the database commits must not resurrect old visuals.
        // The accepted configuration is retained for the next chart restore.
        if(!disposed&&owner&&await store.identity()===owner){
          scripts.set(row.id,row);
          if(request!==epoch){if(layer)chart.remove(layer);layer=null;return row;}
        }else{dispose();throw Error('Account changed.');}
        check();bump(row.id);clearLayer(row.id);
        if(layer){layers.set(row.id,layer);fingerprints.set(row.id,calculationKey);layer=null;}
        return row;
      }finally{if(layer)chart.remove(layer);}
    });
  }
  async function addToChart(id,candles,{persist=true,key=null}={}){
    ensure();const row=scripts.get(id);
    if(!row)throw new Error('Indicator not found in your workspace.');
    if(!runtime||!chart)throw new Error('Private chart runtime not available.');
    if(!Array.isArray(candles)||!candles.length||candles.length>5000)throw new Error('Invalid candle window.');
    if(mutations.has(id))throw new Error('Indicator change in progress.');
    if(!persist&&(!row.enabled||running.has(id)))return null;
    if(!prepareSnapshot&&!persist&&layers.has(id)&&fingerprints.get(id)===key&&key!==null)return null;
    const request=epoch,revision=bump(id),token={};
    running.set(id,token);
    try{
    await checkOwner();guard(request,id,revision);
    const snapshot=prepareSnapshot?await prepareSnapshot({source:row.source,candles,inputOverrides:row.input_overrides||{}}):undefined;
    guard(request,id,revision);await checkOwner();guard(request,id,revision);
    // Include historical dependencies and metadata, not just the primary candle.
    const calculationKey=snapshot?JSON.stringify([key??fingerprint(candles),snapshot]):key??fingerprint(candles);
    if(!persist&&layers.has(id)&&fingerprints.get(id)===calculationKey)return null;
    const plots=await runtime.run({source:row.source,candles,inputOverrides:row.input_overrides||{},...(snapshot?{snapshot}:{})});
    guard(request,id,revision);await checkOwner();guard(request,id,revision);
    const safe=validatePineOutput(plots,candles);
    return await write(async()=>{
      guard(request,id,revision);await checkOwner();guard(request,id,revision);
      const layer=chart.add(id,safe,row.display_settings);
      try{
        if(persist){const account=owner;await store.setEnabled(id,true,account);await confirmCommittedOwner(account);if(scripts.has(id))scripts.set(id,{...scripts.get(id),enabled:true});}
        guard(request,id,revision);await checkOwner();guard(request,id,revision);
      }catch(e){chart.remove(layer);throw e;}
      clearLayer(id);layers.set(id,layer);fingerprints.set(id,calculationKey);scripts.set(id,{...row,enabled:true});return safe;
    });
    }finally{if(running.get(id)===token)running.delete(id);}
  }
  async function restore(candles){
    ensure();const failures=[],request=epoch;
    const key=fingerprint(candles);
    for(const row of [...scripts.values()]){
      if(disposed||request!==epoch)break;
      if(!scripts.get(row.id)?.enabled||mutations.has(row.id)||running.has(row.id))continue;
      try{await addToChart(row.id,candles,{persist:false,key});}catch(e){failures.push({id:row.id,message:e.message});}
      if(disposed)break;
    }
    return failures;
  }
  async function duplicate(id){
    ensure();const row=scripts.get(id);
    if(!row)throw Error('Indicator not found in your workspace.');
    const name=row.name.slice(0,113)+' (copy)';
    return save({name,source:row.source,display_settings:structuredClone(row.display_settings||{}),input_overrides:structuredClone(row.input_overrides||{})});
  }
  async function remove(id){
    ensure();if(!scripts.has(id))throw new Error('Indicator not found in your workspace.');
    const request=epoch,revision=bump(id);
    return mutation(id,async()=>{guard(request,id,revision);await checkOwner();guard(request,id,revision);const account=owner;await store.remove(id,account);await confirmCommittedOwner(account);clearLayer(id);scripts.delete(id);});
  }
  async function hide(id){
    ensure();const row=scripts.get(id);if(!row)throw new Error('Indicator not found in your workspace.');
    const request=epoch,revision=bump(id);
    return mutation(id,async()=>{guard(request,id,revision);await checkOwner();guard(request,id,revision);const account=owner;await store.setEnabled(id,false,account);await confirmCommittedOwner(account);clearLayer(id);if(scripts.has(id))scripts.set(id,{...scripts.get(id),enabled:false});});
  }
  // Invalidate pending calculations before a symbol/timeframe switch without dropping saved scripts.
  function chartChanged(){
    ensure();epoch++;running.clear();
    for(const id of layers.keys())clearLayer(id);
    for(const id of scripts.keys())bump(id);
  }
  function dispose(){if(disposed)return;disposed=true;epoch++;for(const id of layers.keys())clearLayer(id);scripts.clear();revisions.clear();fingerprints.clear();running.clear();mutations.clear();owner=null;runtime?.dispose?.();}
  return {load,save,validateDraft,duplicate,addToChart,restore,remove,hide,chartChanged,dispose};
}
