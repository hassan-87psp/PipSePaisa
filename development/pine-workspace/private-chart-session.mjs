// Staged integration, deliberately fail-closed. Do not activate in the production portal.
// Storage stays in the authenticated parent; the chart/runtime receive no account credentials.
import {createPrivatePineStore} from './private-store.mjs';
import {createDrawingStore,createDrawingWorkspace} from './drawing-store.mjs';
import {createPrivatePineWorkspace} from './workspace.mjs';
import {mountPineEditor} from './editor.mjs';
import {mountDrawingTools} from './drawing-tools.mjs';
import {createRefreshScheduler} from './refresh-scheduler.mjs';
import {discoverPineDependencies} from './pine-dependencies.mjs';
export async function mountPrivateChartSession({approval,client,runtime,chart,controller,chartRoot,drawingToolbar,editorRoot,snapshotLoader,resolveDependencies=discoverPineDependencies,onStatus=()=>{}}){
 if(approval?.license!==true||approval?.runtimeIsolation!==true||approval?.databaseIsolation!==true||approval?.dataPermission!==true)throw new Error('Private chart release gates not satisfied');
 if(!runtime||typeof runtime.run!=='function'||typeof runtime.dispose!=='function')throw new Error('Isolated runtime required');
 const store=createPrivatePineStore(client),drawingStore=createDrawingStore(client);
 const owner=await store.identity();let closed=false,sequence=0,chartReady=false;
 let context=null;
 // Dependency resolution is injected by the host; no guessed symbol metadata,
 // no source sent to the data provider and no unsupported interval fallback.
 const prepareSnapshot=snapshotLoader&&resolveDependencies?async({source,candles,inputOverrides})=>{
  const selected=context;if(!selected||selected.abort.signal.aborted)throw Error('Chart context unavailable');
  const requirements=await resolveDependencies({source,inputOverrides,symbol:selected.symbol,resolution:selected.resolution});
  if(context!==selected||selected.abort.signal.aborted)throw Error('Snapshot request superseded');
  const snapshot=await snapshotLoader.load({symbol:selected.symbol,chartResolution:selected.resolution,candles,resolutions:requirements.resolutions,minBars:requirements.minBars??1,signal:selected.abort.signal});
  if(context!==selected||selected.abort.signal.aborted)throw Error('Snapshot request superseded');
  return snapshot;
 }:undefined;
 const pine=createPrivatePineWorkspace({store,runtime,chart,prepareSnapshot});
 const drawing=createDrawingWorkspace({store:drawingStore,render:()=>{},onStatus:s=>onStatus('drawings',s)});
 let unmountDrawing,unmountEditor,authSubscription,timer,offData,offOlder,queue=Promise.resolve();
 function assertOpen(){if(closed)throw new Error('Session closed');}
 async function checkOwner(){assertOpen();if(await store.identity()!==owner){dispose();throw new Error('Account changed');}assertOpen();}
 async function getCandles(){await checkOwner();if(!chartReady)throw new Error('Chart loading');const rows=controller.candles();if(!rows.length)throw new Error('No valid chart history');return rows;}
 function open(symbol,resolution){
  assertOpen();const request=++sequence;chartReady=false;scheduler.clear();context?.abort.abort();snapshotLoader?.clear();context={symbol,resolution,abort:new AbortController()};pine.chartChanged();
  const work=queue.then(async()=>{
   await checkOwner();if(request!==sequence)return;
   await drawing.flush();
   await drawing.open(symbol,resolution);
   if(request!==sequence||closed)return;
   await controller.open(symbol,resolution);
   await checkOwner();if(request!==sequence)return;
   chartReady=true;
   const rows=await getCandles();
   if(request!==sequence)return;
   const errors=await pine.restore(rows);
   if(request===sequence&&!closed)onStatus('indicators',errors.length?'restore-incomplete':'restored');
  });
  queue=work.catch(e=>{if(!closed&&request===sequence)onStatus('session',e.message);});return work;
 }
 let computing=false;
 async function refreshIndicators(){
  if(computing||closed||!chartReady)return;
  const request=sequence;computing=true;
  try{const rows=await getCandles();if(request!==sequence)return;const errors=await pine.restore(rows);if(!closed&&request===sequence)onStatus('indicators',errors.length?'calculation-incomplete':'current');}finally{computing=false;}
 }
 const scheduler=createRefreshScheduler({run:refreshIndicators,onError:e=>{if(!closed)onStatus('indicators',e.message);},delayMs:750});
 function dispose(){
  if(closed)return;closed=true;sequence++;chartReady=false;
  context?.abort.abort();scheduler.dispose();offData?.();offOlder?.();snapshotLoader?.dispose();clearInterval(timer);authSubscription?.unsubscribe();unmountEditor?.();unmountDrawing?.();drawing.dispose();pine.dispose();controller.dispose();chart.dispose();
 }
 try{
  const initialRecords=await pine.load();await checkOwner();
  unmountDrawing=mountDrawingTools({root:chartRoot,toolbar:drawingToolbar,chart,workspace:drawing,onError:e=>onStatus('drawings',e)});
  unmountEditor=mountPineEditor(editorRoot,{workspace:pine,getCandles,restoreOnMount:false,initialRecords});
  authSubscription=client.auth.onAuthStateChange?.((_event,session)=>{if(!session?.user||session.user.id!==owner)dispose();})?.data?.subscription;
  offData=controller.subscribeData?.(event=>{if(event.kind==='source-transition'&&context){context.abort.abort();context={...context,abort:new AbortController()};snapshotLoader?.clear();pine.chartChanged();}if(chartReady)scheduler.request();});
  if(controller.canLoadOlder?.()&&chart.onNeedOlder)offOlder=chart.onNeedOlder(()=>{if(chartReady&&!closed){void controller.older().catch(e=>{if(!closed)onStatus('history',e.message);});}});
  // Poll bounded dependency snapshots even if the primary chart has no tick.
  timer=setInterval(()=>{if(chartReady)scheduler.request();},5000);
 }catch(e){dispose();throw e;}
 return {open,refreshIndicators:()=>scheduler.request(),flushDrawings:()=>drawing.flush(),dispose,checkOwner};
}
