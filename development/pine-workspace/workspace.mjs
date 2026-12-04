// Prototype only. The caller must supply a licensed isolated runtime and a controllable chart.
export function createPrivatePineWorkspace({store,runtime,chart}) {
  let epoch=0, disposed=false, scripts=new Map(), layers=new Map(), revisions=new Map();
  function ensure(){if(disposed)throw new Error('Workspace closed.');}
  function clearLayer(id){const layer=layers.get(id);if(layer){chart.remove(layer);layers.delete(id);}}
  function bump(id){const n=(revisions.get(id)||0)+1;revisions.set(id,n);return n;}
  async function load(){
    ensure();
    const request=++epoch;
    const records=await store.list();
    if(disposed||request!==epoch)throw new Error('Workspace changed.');
    for(const id of layers.keys())clearLayer(id);
    scripts=new Map(records.map(row=>[row.id,row]));
    return records;
  }
  async function save(draft){
    ensure();
    const request=epoch;
    const row=await store.save(draft);
    if(disposed||request!==epoch)throw new Error('Workspace changed.');
    bump(row.id);clearLayer(row.id);scripts.set(row.id,row);
    return row;
  }
  async function addToChart(id,candles){
    ensure();
    const row=scripts.get(id);
    if(!row)throw new Error('Indicator not found in your workspace.');
    if(!runtime||!chart)throw new Error('Private chart runtime not available.');
    if(!Array.isArray(candles)||!candles.length||candles.length>5000)throw new Error('Invalid candle window.');
    const request=epoch, revision=bump(id);
    const plots=await runtime.run({source:row.source,candles});
    if(disposed||request!==epoch||revision!==revisions.get(id))throw new Error('Workspace changed.');
    if(!Array.isArray(plots)||!plots.length||plots.length>32)throw new Error('Unsupported or empty plot output.');
    const safe=plots.map(plot=>{
      if(typeof plot.title!=='string'||!Array.isArray(plot.points)||plot.points.length>candles.length)throw new Error('Invalid plot.');
      const points=plot.points.map(p=>{
        if(!Number.isSafeInteger(p.time)||!Number.isFinite(p.value))throw new Error('Invalid plot point.');
        return {time:p.time,value:p.value};
      });
      if(points.some((p,i)=>i&&p.time<=points[i-1].time))throw new Error('Plot times must increase.');
      return {title:plot.title.slice(0,120),points};
    });
    const layer=chart.add(id,safe);
    clearLayer(id);layers.set(id,layer);
    return safe;
  }
  async function remove(id){
    ensure();const request=epoch;bump(id);
    await store.remove(id);
    if(disposed||request!==epoch)throw new Error('Workspace changed.');
    clearLayer(id);scripts.delete(id);
  }
  function hide(id){bump(id);clearLayer(id);}
  function dispose(){disposed=true;epoch++;for(const id of layers.keys())clearLayer(id);scripts.clear();revisions.clear();runtime?.dispose?.();}
  return {load,save,addToChart,remove,hide,dispose};
}
