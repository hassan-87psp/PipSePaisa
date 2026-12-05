// Prototype only. Requires a licensed, isolated runtime and a controllable chart.
export function createPrivatePineWorkspace({store,runtime,chart}) {
  let epoch=0,disposed=false,owner=null,scripts=new Map(),layers=new Map(),revisions=new Map(),writes=Promise.resolve();
  function ensure(){if(disposed)throw new Error('Workspace closed.');}
  function clearLayer(id){const layer=layers.get(id);if(layer){chart.remove(layer);layers.delete(id);}}
  function bump(id){const n=(revisions.get(id)||0)+1;revisions.set(id,n);return n;}
  function guard(request,id,revision){if(disposed||request!==epoch||(id&&revision!==revisions.get(id)))throw new Error('Workspace changed.');}
  async function checkOwner(){ensure();const actual=await store.identity();if(!owner||actual!==owner){dispose();throw new Error('Account changed.');}}
  function write(fn){const pending=writes.then(fn);writes=pending.catch(()=>{});return pending;}
  async function load(){
    ensure();const request=++epoch;
    for(const id of layers.keys())clearLayer(id);
    scripts.clear();owner=null;
    const uid=await store.identity();const records=await store.list();
    guard(request);if(await store.identity()!==uid){dispose();throw new Error('Account changed.');}
    guard(request);owner=uid;scripts=new Map(records.map(row=>[row.id,row]));return records;
  }
  async function save(draft){
    ensure();const request=epoch;
    if(draft.id&&!scripts.has(draft.id))throw new Error('Indicator not found in your workspace.');
    if(draft.id)bump(draft.id);
    return write(async()=>{guard(request);await checkOwner();guard(request);const row=await store.save(draft,owner);guard(request);await checkOwner();guard(request);bump(row.id);clearLayer(row.id);scripts.set(row.id,row);return row;});
  }
  async function addToChart(id,candles,{persist=true}={}){
    ensure();const row=scripts.get(id);
    if(!row)throw new Error('Indicator not found in your workspace.');
    if(!runtime||!chart)throw new Error('Private chart runtime not available.');
    if(!Array.isArray(candles)||!candles.length||candles.length>5000)throw new Error('Invalid candle window.');
    const request=epoch,revision=bump(id);
    await checkOwner();guard(request,id,revision);
    const plots=await runtime.run({source:row.source,candles,inputOverrides:row.input_overrides||{}});
    guard(request,id,revision);await checkOwner();guard(request,id,revision);
    if(!Array.isArray(plots)||!plots.length||plots.length>32)throw new Error('Unsupported or empty plot output.');
    const allowedTimes=new Set(candles.map(c=>Math.floor(c.openTime/1000)));
    const safe=plots.map(plot=>{
      if(typeof plot.title!=='string'||!Array.isArray(plot.points)||plot.points.length>candles.length)throw new Error('Invalid plot.');
      const points=plot.points.map(p=>{
        if(!Number.isSafeInteger(p.time)||!allowedTimes.has(p.time)||!Number.isFinite(p.value))throw new Error('Invalid plot point.');
        return {time:p.time,value:p.value};
      });
      if(points.some((p,i)=>i&&p.time<=points[i-1].time))throw new Error('Plot times must increase.');
      return {title:plot.title.slice(0,120),points};
    });
    return write(async()=>{
      guard(request,id,revision);await checkOwner();guard(request,id,revision);
      const layer=chart.add(id,safe,row.display_settings);
      try{
        if(persist)await store.setEnabled(id,true,owner);
        guard(request,id,revision);await checkOwner();guard(request,id,revision);
      }catch(e){chart.remove(layer);throw e;}
      clearLayer(id);layers.set(id,layer);scripts.set(id,{...row,enabled:true});return safe;
    });
  }
  async function restore(candles){
    ensure();const failures=[],request=epoch;
    for(const row of [...scripts.values()]){
      if(disposed||request!==epoch)break;
      if(!row.enabled)continue;
      try{await addToChart(row.id,candles,{persist:false});}catch(e){failures.push({id:row.id,message:e.message});}
      if(disposed)break;
    }
    return failures;
  }
  async function remove(id){
    ensure();if(!scripts.has(id))throw new Error('Indicator not found in your workspace.');
    const request=epoch,revision=bump(id);
    return write(async()=>{guard(request,id,revision);await checkOwner();guard(request,id,revision);await store.remove(id,owner);guard(request,id,revision);clearLayer(id);scripts.delete(id);});
  }
  async function hide(id){
    ensure();const row=scripts.get(id);if(!row)throw new Error('Indicator not found in your workspace.');
    const request=epoch,revision=bump(id);
    return write(async()=>{guard(request,id,revision);await checkOwner();guard(request,id,revision);await store.setEnabled(id,false,owner);guard(request,id,revision);clearLayer(id);scripts.set(id,{...row,enabled:false});});
  }
  // Invalidate pending calculations before a symbol/timeframe switch without dropping saved scripts.
  function chartChanged(){
    ensure();epoch++;
    for(const id of layers.keys())clearLayer(id);
    for(const id of scripts.keys())bump(id);
  }
  function dispose(){if(disposed)return;disposed=true;epoch++;for(const id of layers.keys())clearLayer(id);scripts.clear();revisions.clear();owner=null;runtime?.dispose?.();}
  return {load,save,addToChart,restore,remove,hide,chartChanged,dispose};
}
