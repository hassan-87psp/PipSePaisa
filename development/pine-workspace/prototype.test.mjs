import test from 'node:test';
import assert from 'node:assert/strict';
import {createPrivatePineWorkspace} from './workspace.mjs';
import {createPrivatePineStore} from './private-store.mjs';
import {PineTS} from 'pinets';
const sample='//@version=6\nindicator("SMA", overlay=true)\nplot(ta.sma(close, 3), "SMA")';
const candles=Array.from({length:24},(_,i)=>({openTime:1704067200000+i*60000,closeTime:1704067259999+i*60000,open:100+i,high:102+i,low:99+i,close:101+i,volume:100}));
function harness(){
  const records=[{id:'owned',source:sample,name:'SMA'}], layers=new Map();
  const runtime={async run({source,candles}) {
    const {plots}=await new PineTS(candles).run(source);
    return Object.entries(plots).filter(([,p])=>Array.isArray(p.data)&&p.data.some(x=>Number.isFinite(x.value))).map(([title,p])=>({
      title,points:p.data.filter(x=>Number.isFinite(x.value)).map(x=>({time:Math.floor(x.time/1000),value:x.value}))
    }));
  }};
  const chart={add(id,plots){const layer={id,plots};layers.set(layer,true);return layer;},remove(layer){layers.delete(layer);}};
  const store={identity:async()=> 'owner',list:async()=>records,save:async x=>x,remove:async()=>{},setEnabled:async(id,enabled)=>{records.find(r=>r.id===id).enabled=enabled;}};
  return {workspace:createPrivatePineWorkspace({store,runtime,chart}),layers,records,store,runtime,chart};
}
test('original Pine v6 executes and Add to Chart publishes calculated SMA plot',async()=>{
  const {workspace,layers}=harness();
  await workspace.load();
  const plots=await workspace.addToChart('owned',candles);
  assert.equal(plots.find(x=>x.title==='SMA').points.at(-1).value,123);
  assert.equal(layers.size,1);
  await workspace.hide('owned');assert.equal(layers.size,0);
  await assert.rejects(workspace.addToChart('other-user',candles),/not found/);
  workspace.dispose();
});
test('account disposal prevents pending execution from publishing a layer',async()=>{
  let resolve,started;const entered=new Promise(r=>started=r);
  const workspace=createPrivatePineWorkspace({
    store:{identity:async()=> 'owner',list:async()=>[{id:'owned',source:sample}]},
    runtime:{run:()=>new Promise(r=>{resolve=r;started();})},
    chart:{add(){assert.fail('stale chart update');},remove(){}}
  });
  await workspace.load();
  const pending=workspace.addToChart('owned',candles);
  await entered;workspace.dispose();
  resolve([{title:'SMA',points:[{time:1,value:5}]}]);
  await assert.rejects(pending,/Workspace changed/);
});
test('native Pine version validation and unauthenticated request rejection',async()=>{
  const store=createPrivatePineStore({auth:{getUser:async()=>({data:{user:null}})}});
  assert.equal(store.validate('Example',sample).pine_version,6);
  assert.throws(()=>store.validate('Example','alert(1)'),/version/);
  await assert.rejects(store.list(),/Sign in/);
});

test('only enabled saved indicators restore on a new workspace',async()=>{
 const {workspace,records,store,runtime,chart,layers}=harness();await workspace.load();await workspace.addToChart('owned',candles);assert.equal(records[0].enabled,true);workspace.dispose();
 const fresh=createPrivatePineWorkspace({store,runtime,chart});await fresh.load();assert.deepEqual(await fresh.restore(candles),[]);assert.equal(layers.size,1);await fresh.hide('owned');assert.equal(records[0].enabled,false);fresh.dispose();
});

test('chart switch discards late Pine results but restores enabled indicators',async()=>{
 const {workspace,layers,records,runtime}=harness();await workspace.load();await workspace.addToChart('owned',candles);
 let finish,started;const entered=new Promise(r=>started=r);const original=runtime.run;
 runtime.run=()=>new Promise(r=>{finish=r;started();});
 const pending=workspace.addToChart('owned',candles);await entered;workspace.chartChanged();
 assert.equal(layers.size,0);finish([{title:'SMA',points:[{time:candles[0].openTime/1000,value:101}]}]);
 await assert.rejects(pending,/Workspace changed/);assert.equal(layers.size,0);assert.equal(records[0].enabled,true);
 runtime.run=original;assert.deepEqual(await workspace.restore(candles),[]);assert.equal(layers.size,1);workspace.dispose();
});
test('combined chart session rejects incomplete release approvals before touching any dependency',async()=>{
 const {mountPrivateChartSession}=await import('./private-chart-session.mjs');
 await assert.rejects(mountPrivateChartSession({approval:{license:true,runtimeIsolation:false,databaseIsolation:true,dataPermission:true}}),/release gates/);
 await assert.rejects(mountPrivateChartSession({approval:{license:true,runtimeIsolation:true,databaseIsolation:true,dataPermission:true}}),/Isolated runtime/);
});

test('private store refuses writes if account changed before database request',async()=>{
 let uid='B',requests=0;
 const store=createPrivatePineStore({auth:{getUser:async()=>({data:{user:{id:uid}}})},from(){requests++;throw Error('Unexpected request');}});
 await assert.rejects(store.save({name:'Private',source:sample},'A'),/Account changed/);
 await assert.rejects(store.setEnabled('owned',true,'A'),/Account changed/);
 await assert.rejects(store.remove('owned','A'),/Account changed/);
 assert.equal(requests,0);
});

test('Pine v5 runtime input overrides change calculated plots without changing source',async()=>{
 const {Indicator}=await import('pinets');
 const {validateInputOverrides}=await import('./input-overrides.mjs');
 const code='//@version=5\nindicator("Configurable SMA", overlay=true)\nlen = input.int(3, "Length")\nplot(ta.sma(close,len),"SMA")';
 const overrides=validateInputOverrides({Length:5});
 const {plots:defaults}=await new PineTS(candles).run(code);
 const {plots:changed}=await new PineTS(candles).run(new Indicator(code,{...overrides}));
 assert.equal(defaults.SMA.data.at(-1).value,123);
 assert.equal(changed.SMA.data.at(-1).value,122);
 assert.throws(()=>validateInputOverrides(JSON.parse('{"__proto__":1}')),/title/);
 assert.throws(()=>validateInputOverrides({Length:{value:5}}),/values/);
 assert.throws(()=>validateInputOverrides({Length:Infinity}),/values/);
});
test('workspace passes stored runtime input overrides separately from original script',async()=>{
 const {workspace,records,runtime}=harness();
 records[0].input_overrides={Length:7};
 const original=records[0].source;
 let received;const run=runtime.run;runtime.run=async args=>{received=args;return run(args);};
 await workspace.load();await workspace.addToChart('owned',candles);
 assert.equal(received.source,original);assert.deepEqual(received.inputOverrides,{Length:7});workspace.dispose();
});

test('multiple independent Pine overlays preserve source and can be hidden independently',async()=>{
 const {workspace,records,layers,runtime}=harness();
 const other='//@version=5\nindicator("Second", overlay=true)\nplot(ta.sma(close, 5),"Second")';
 records.push({id:'second',source:other,name:'Second',input_overrides:{},display_settings:{lineColor:'#2468ac',lineWidth:3}});
 await workspace.load();
 await workspace.addToChart('owned',candles);const second=await workspace.addToChart('second',candles);
 assert.equal(second.find(x=>x.title==='Second').points.at(-1).value,122);
 assert.equal(layers.size,2);assert.equal(records[1].source,other);
 await workspace.hide('owned');assert.equal(layers.size,1);
 assert.equal([...layers.keys()][0].id,'second');workspace.dispose();
});

test('large native indicator source is retained verbatim within 256 KiB quota',()=>{
 const store=createPrivatePineStore({});
 const large=sample+'\n// '+ 'x'.repeat(120224);
 assert.equal(store.validate('Large indicator',large).source,large);
 assert.throws(()=>store.validate('Too large',sample+'\n// '+'x'.repeat(262144)),/256 KiB/);
});

test('unchanged market snapshots skip redundant calculations, changed candles refresh',async()=>{
 const {workspace,runtime}=harness();let calls=0;const run=runtime.run;runtime.run=async a=>{calls++;return run(a);};
 await workspace.load();await workspace.addToChart('owned',candles);await workspace.restore(candles.map(c=>({...c})));assert.equal(calls,1);
 const changed=candles.map((c,i)=>i===candles.length-1?{...c,close:c.close-.5}:c);
 await workspace.restore(changed);assert.equal(calls,2);await workspace.restore(changed);assert.equal(calls,2);
 workspace.chartChanged();await workspace.restore(changed);assert.equal(calls,3);workspace.dispose();
});
test('background restore cannot invalidate a pending hide or resurrect its layer',async()=>{
 const {workspace,store,records,runtime,layers}=harness();await workspace.load();await workspace.addToChart('owned',candles);
 let finish,entered;const start=new Promise(r=>entered=r);store.setEnabled=async(id,enabled)=>{entered();await new Promise(r=>finish=r);records[0].enabled=enabled;};
 const hiding=workspace.hide('owned');await start;assert.deepEqual(await workspace.restore(candles),[]);finish();await hiding;
 assert.equal(layers.size,0);assert.equal(records[0].enabled,false);await workspace.restore(candles);assert.equal(layers.size,0);workspace.dispose();
});
test('ten independent indicators restore without repeat calculation on unchanged history',async()=>{
 const {workspace,records,runtime,layers}=harness();records[0].enabled=true;
 for(let i=1;i<10;i++)records.push({id:'ind-'+i,name:'Synthetic '+i,source:sample,enabled:true});
 let calls=0;const run=runtime.run;runtime.run=async a=>{calls++;return run(a);};
 await workspace.load();assert.deepEqual(await workspace.restore(candles),[]);assert.equal(layers.size,10);
 await workspace.restore(candles);assert.equal(calls,10);await workspace.hide('ind-3');assert.equal(layers.size,9);workspace.dispose();assert.equal(layers.size,0);
});

test('higher timeframe revisions recalculate unchanged primary candles and retain valid layer on failure',async()=>{
 const {store,runtime,chart,records,layers}=harness();records[0].enabled=true;
 let higher=10,fail=false,calls=0;const run=runtime.run;
 runtime.run=async a=>{calls++;assert.equal(a.snapshot.history['60'][0].close,higher);if(fail)throw Error('fixture runtime failure');return run(a);};
 const workspace=createPrivatePineWorkspace({store,runtime,chart,prepareSnapshot:async()=>({symbol:'TEST',chartResolution:'1',history:{'60':[{...candles[0],open:higher,high:higher,low:higher,close:higher}]}})});
 await workspace.load();assert.deepEqual(await workspace.restore(candles),[]);assert.equal(calls,1);
 await workspace.restore(candles);assert.equal(calls,1);
 higher=11;await workspace.restore(candles);assert.equal(calls,2);assert.equal(layers.size,1);
 const old=[...layers.keys()][0];higher=12;fail=true;assert.equal((await workspace.restore(candles)).length,1);assert.equal(layers.has(old),true);
 fail=false;await workspace.restore(candles);assert.equal(calls,4);assert.equal(layers.has(old),false);workspace.dispose();
});

test('duplicate creates disabled private copy with identical source and independent settings',async()=>{
 const {workspace,store,records,layers}=harness();records[0].display_settings={lineColor:'#2468ac',lineWidth:4};records[0].input_overrides={Length:7};
 store.save=async (draft,owner)=>{assert.equal(owner,'owner');assert.equal(draft.id,undefined);return {...draft,id:'copy',enabled:false};};
 await workspace.load();await workspace.addToChart('owned',candles);const copy=await workspace.duplicate('owned');
 assert.equal(copy.source,records[0].source);assert.equal(copy.enabled,false);assert.equal(copy.name,'SMA (copy)');assert.deepEqual(copy.input_overrides,{Length:7});
 copy.input_overrides.Length=11;assert.equal(records[0].input_overrides.Length,7);assert.equal(layers.size,1);
 await assert.rejects(workspace.duplicate('unknown'),/not found/);workspace.dispose();
});

test('active draft edit preserves previous source and visuals if execution, rendering or persistence fails',async()=>{
 const {workspace,store,records,runtime,chart,layers}=harness();
 store.save=async d=>{records[0]={...records[0],...d};return records[0];};
 await workspace.load();await workspace.addToChart('owned',candles);const old=[...layers.keys()][0];
 const draft={id:'owned',name:'Edited',source:sample.replace('3)','5)')};
 const run=runtime.run;runtime.run=async()=>{throw Error('invalid draft');};
 await assert.rejects(workspace.save(draft,{candles}),/invalid draft/);
 assert.equal(records[0].source,sample);assert.ok(layers.has(old));
 runtime.run=run;const add=chart.add;chart.add=()=>{throw Error('render failed');};
 await assert.rejects(workspace.save(draft,{candles}),/render failed/);
 assert.equal(records[0].source,sample);assert.ok(layers.has(old));chart.add=add;
 const save=store.save;store.save=async()=>{throw Error('storage failed');};
 await assert.rejects(workspace.save(draft,{candles}),/storage failed/);
 assert.equal(records[0].source,sample);assert.equal(layers.size,1);assert.ok(layers.has(old));
 store.save=save;const result=await workspace.save(draft,{candles});assert.equal(result.enabled,true);assert.equal(result.source,draft.source);assert.equal(layers.size,1);assert.ok(!layers.has(old));workspace.dispose();
});
test('draft execution cannot commit after chart context switches',async()=>{
 const {workspace,store,runtime,layers}=harness();await workspace.load();await workspace.addToChart('owned',candles);
 let finish,started;const ready=new Promise(r=>started=r);runtime.run=()=>new Promise(r=>{finish=r;started();});
 store.save=async()=>assert.fail('obsolete draft written');
 const pending=workspace.save({id:'owned',name:'Draft',source:sample},{candles});await ready;workspace.chartChanged();
 finish([{title:'SMA',points:[{time:candles[0].openTime/1000,value:101}]}]);await assert.rejects(pending,/Workspace changed/);assert.equal(layers.size,0);workspace.dispose();
});
test('style overrides are optional and explicitly validated',async()=>{
 const {validateDisplaySettings}=await import('./private-store.mjs');
 assert.deepEqual(validateDisplaySettings(),{});assert.deepEqual(validateDisplaySettings({lineWidth:4}),{lineWidth:4});assert.throws(()=>validateDisplaySettings({lineColor:'bad'}),/Invalid/);
});

test('isolated runner calculates original v5 and v6 multi-plot scripts against independent reference values',async()=>{
 const {spawnSync}=await import('node:child_process');
 const {fileURLToPath}=await import('node:url');
 const runner=fileURLToPath(new URL('./runner.mjs',import.meta.url));
 for(const version of [5,6]){
  const source='//@version='+version+'\nindicator("Compatibility fixture", overlay=true)\nplot(ta.sma(close, 3), "Mean")\nplot(ta.highest(high, 4), "High")\nplot(ta.lowest(low, 4), "Low")';
  const result=spawnSync(process.execPath,[runner],{input:JSON.stringify({source,candles}),encoding:'utf8',timeout:15000,maxBuffer:8*1024*1024});
  assert.equal(result.status,0,'Runner failed for Pine v'+version+': '+String(result.stderr).slice(0,500));
  const plots=JSON.parse(result.stdout);
  const last=candles.at(-1);
  const expected={Mean:candles.slice(-3).reduce((n,c)=>n+c.close,0)/3,High:Math.max(...candles.slice(-4).map(c=>c.high)),Low:Math.min(...candles.slice(-4).map(c=>c.low))};
  for(const [title,value] of Object.entries(expected)){
   const point=plots.find(p=>p.title===title)?.points.at(-1);
   assert.ok(point,title+' missing');assert.equal(point.time,last.openTime/1000);assert.ok(Math.abs(point.value-value)<1e-9,title+' differs from reference');
  }
 }
});
test('isolated runner rejects invalid candle windows and extra protocol fields',async()=>{
 const {spawnSync}=await import('node:child_process');
 const {fileURLToPath}=await import('node:url');
 const runner=fileURLToPath(new URL('./runner.mjs',import.meta.url));
 const invalid=[
  {source:sample,candles:[candles[1],candles[0]]},
  {source:sample,candles:[{...candles[0],low:500}]},
  {source:sample,candles:[{...candles[0],volume:-1}]},
  {source:sample,candles:[{...candles[0],closeTime:candles[0].openTime-1}]},
  {source:sample,candles,unexpected:true}
 ];
 for(const request of invalid){
  const result=spawnSync(process.execPath,[runner],{input:JSON.stringify(request),encoding:'utf8',timeout:15000,maxBuffer:8*1024*1024});
  assert.ifError(result.error);assert.notEqual(result.status,0);assert.equal(result.stdout,'');assert.match(result.stderr,/Invalid (snapshot candle|Pine request)/);
 }
});

test('committed hide or delete remains effective when chart switches during persistence',async()=>{
 for(const operation of ['hide','remove']){
  const {workspace,store,records,layers}=harness();await workspace.load();await workspace.addToChart('owned',candles);
  let release,entered;const started=new Promise(r=>entered=r);
  if(operation==='hide')store.setEnabled=async(id,enabled)=>{entered();await new Promise(r=>release=r);records[0].enabled=enabled;};
  else store.remove=async()=>{entered();await new Promise(r=>release=r);records.splice(0,1);};
  const pending=workspace[operation]('owned');await started;workspace.chartChanged();release();await pending;
  assert.deepEqual(await workspace.restore(candles),[]);assert.equal(layers.size,0);
  if(operation==='remove')await assert.rejects(workspace.addToChart('owned',candles),/not found/);
  workspace.dispose();
 }
});
test('committed Add to Chart survives a context switch without publishing stale plots',async()=>{
 const {workspace,store,records,layers}=harness();await workspace.load();
 let release,entered;const started=new Promise(r=>entered=r);
 store.setEnabled=async(id,enabled)=>{entered();await new Promise(r=>release=r);records[0].enabled=enabled;};
 const pending=workspace.addToChart('owned',candles);await started;workspace.chartChanged();release();
 await assert.rejects(pending,/Workspace changed/);assert.equal(layers.size,0);assert.equal(records[0].enabled,true);
 assert.deepEqual(await workspace.restore(candles),[]);assert.equal(layers.size,1);workspace.dispose();
});
