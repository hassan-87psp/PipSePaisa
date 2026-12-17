import {createOwnerArchiveBridge} from './owner-archive-bridge.mjs?v=4-catalogue';
import {prepareDrawingFrame} from './owner-drawing-bridge.mjs?v=51-integrated';
import {createDrawingCoordinator} from './owner-drawing-port.mjs?v=51-integrated';
import {createDrawingStore} from './owner-drawing-store.mjs?v=51-integrated';
import {backgroundAlertRequest} from './owner-background-alerts.mjs?v=1';
import {createOwnerPreferences} from './owner-preferences.mjs?v=51-integrated';
import {createWorkspaceSync} from './workspace-sync.mjs?v=1';
import {mountGoldHistory,requestCentralNativeOlder,requestCentralNativeSeed,requestAutomaticGoldHistory} from './gold-history-bridge.mjs?v=24-auto-gold';
const API='https://pipsepaisa-api.vercel.app/api/private-chart';
const BASE='https://etfolhinohgmskbfjoyh.supabase.co';
const KEY='sb_publishable_LgmfuH2ePiY8fxNGs7nTTA_FSS_oPBw';
// Bounded above the current renderer size; the document must carry the exact nonce requested for its own pane.
// Bounded response limit: the workspace with the complete Pine engine is approximately 720k characters.
export const WORKSPACE_LIMIT=900000;
export function validWorkspace(payload,nonce){return typeof payload?.html==='string'&&payload.html.length<=WORKSPACE_LIMIT&&typeof nonce==='string'&&nonce.length>=20&&payload.html.includes('<meta name="psp-drawing-nonce" content="'+nonce+'">');}
export function mountOwnerChart({client,request=fetch,doc=document,win=window,prepare=prepareDrawingFrame,loadEditor=()=>import('/development/pine-workspace/storage-only.mjs?v=7-compact')}={}){
 const panel=doc.getElementById('access-panel'),state=doc.getElementById('access-state'),login=doc.getElementById('login'),retry=doc.getElementById('retry-access'),workspace=doc.getElementById('owner-workspace'),host=doc.getElementById('private-chart-host'),editor=doc.getElementById('private-editor'),toggle=doc.getElementById('pine-toggle'),fullscreen=doc.getElementById('workspace-fullscreen');
 const resize=doc.getElementById('editor-resize'),expand=doc.getElementById('editor-expand'),layout=doc.getElementById('workspace-grid'),gridStatus=doc.getElementById('workspace-grid-status');
 let extraFrames=[],gridEpoch=0,gridAbort=null,primaryResolution=null;const paneNonces=new Map(),paneBridges=new Map(),syncTimeframe=doc.getElementById('sync-timeframe');
 function syncPane(pane){const nonce=paneNonces.get(pane);if(granted&&!historyDispose&&syncTimeframe?.checked&&nonce&&primaryResolution&&pane.isConnected)pane.contentWindow.postMessage({type:'psp-chart-sync-timeframe',nonce,resolution:primaryResolution},'*');}
 if(syncTimeframe)syncTimeframe.onchange=()=>{for(const pane of extraFrames)syncPane(pane);saveShell();};
 let coordinator=null,sharedDrawingSupport=false,streamSharing=false,restoringShell=false;
 function shellKey(){return 'psp-private-chart-shell-v1:'+owner;}
 function saveShell(){if(!granted||!owner||restoringShell||historyDispose)return;try{win.localStorage.setItem(shellKey(),JSON.stringify({grid:[1,2,4].includes(Number(layout?.value))?Number(layout.value):1,sync:syncTimeframe?.checked===true}));workspaceSync?.changed();}catch{}}
 async function restoreShell(){const n=epoch;await workspaceReady;if(!layout||!granted||n!==epoch)return;let value;try{const raw=win.localStorage.getItem(shellKey());if(raw&&raw.length<256)value=JSON.parse(raw);}catch{}if(!value||![1,2,4].includes(value.grid))return;restoringShell=true;try{if(syncTimeframe)syncTimeframe.checked=value.sync===true;layout.value=String(value.grid);if(value.grid!==1)await changeGrid();}finally{restoringShell=false;}}
 const historyHost=doc.getElementById('gold-history-host'),historyToggle=doc.getElementById('gold-history-toggle');let historyDispose=null,centralEnabled=false;
 function closeHistory(){historyDispose?.();historyDispose=null;if(historyHost)historyHost.hidden=true;host.hidden=false;if(historyToggle){historyToggle.hidden=true;historyToggle.setAttribute('aria-pressed','false');historyToggle.textContent='Gold History';historyToggle.title='Switch to separate private Gold historical sources';}toggle.disabled=!granted;if(layout)layout.disabled=!granted;}
 function openHistory(initialArchive=null){if(!granted||!historyHost||!historyToggle)return;if(historyDispose){if(!initialArchive){closeHistory();return;}closeHistory();}const n=epoch,id=owner;collapseEditor();clearExtra();if(layout)layout.disabled=true;toggle.disabled=true;host.hidden=true;historyHost.hidden=false;historyToggle.hidden=false;historyToggle.setAttribute('aria-pressed','true');historyToggle.textContent='Native chart';historyToggle.title='Return to native Biquote chart';historyDispose=mountGoldHistory({client,request,owner:id,isCurrent:()=>active(n,id),host:historyHost,win,doc,initialArchive,centralEnabled});}
 if(historyToggle&&historyHost){historyToggle.hidden=true;historyToggle.onclick=()=>openHistory();}
 // Indicators shared with this account are calculated on the server; the relay is loaded only when the server offers them.
 let protectedOffered=false,protectedRelay=null;
 async function protectedCall(query,signal){const {data,error}=await readSession(signal);if(error||!data?.session?.access_token||data.session.user?.id!==owner)throw Error('Sign in required');const r=await request(API,{method:'POST',headers:{Authorization:'Bearer '+data.session.access_token,'Content-Type':'application/json'},body:JSON.stringify({mode:'protected-indicator',query}),cache:'no-store',credentials:'omit',redirect:'error',signal});return {status:r.status,body:await r.json().catch(()=>null)};}
 async function mountProtected(){if(!protectedOffered||protectedRelay)return;const n=epoch,id=owner,target=frame,nonce=frameNonce;try{const mod=await import('./protected-indicators.mjs?v=2');if(!active(n,id)||protectedRelay)return;protectedRelay=mod.createProtectedRelay({call:protectedCall,rpc:async(name,args)=>{const {data,error}=await client.rpc(name,args);if(error)throw Error('Request failed');return data;},scripts:async()=>{const {data,error}=await client.from('psp_private_pine_scripts').select('id,name,enabled').eq('user_id',id).order('name').limit(100);return error||!Array.isArray(data)?[]:data;},runScript:script=>editorAction(script,'activate'),requestPine:pineRequest,post:m=>{if(active(n,id)&&target===frame)target.contentWindow.postMessage({...m,nonce},'*');},isCurrent:()=>active(n,id),doc});await protectedRelay.start();}catch{/* optional feature */}}
 let pineEnabled=false,pineReady=false,pineSequence=0;const pinePending=new Map();
 function pineRequest(op,draft){if(!granted||!pineEnabled||!pineReady||!frame?.contentWindow)return Promise.reject(Error('Pine runtime unavailable.'));if(pinePending.size>=8)return Promise.reject(Error('Pine request limit reached.'));const id=++pineSequence;return new Promise((resolve,reject)=>{const timer=setTimeout(()=>{pinePending.delete(id);reject(Error('Pine calculation timed out.'));},70000);pinePending.set(id,{resolve,reject,timer});frame.contentWindow.postMessage({type:'psp-pine-request',nonce:frameNonce,id,op,draft:{id:draft.id,...(draft.items?{items:draft.items}:{}),...(draft.protected?{protected:draft.protected,name:draft.name}:{}),source:draft.source,input_overrides:draft.input_overrides,display_settings:draft.display_settings,hidden:draft.hidden}},'*');});}
 let epoch=0,granted=false,owner=null,bridge=null,editorDispose=null,frame=null,timer=null,closed=false,checking=false,abort=null,authSubscription=null,editorLoading=false,frameNonce=null,resizeDrag=null;
 // A settings dialog opened from the chart legend needs its editor mounted, not shown.
 function leaveSettings(){if(editor.classList.contains('settings-only')){editor.classList.remove('settings-only');editor.hidden=true;}}
 editor.addEventListener('psp-pine-legend-done',leaveSettings);
 async function editorAction(script,action){const detail={id:script,action},n=epoch,id=owner,open=!editor.hidden;if(action==='source'){if(!open)toggle.click();}else if(!open)editor.classList.add('settings-only');editor.hidden=false;await mountEditor();for(let i=0;i<40&&editorLoading;i++)await new Promise(r=>setTimeout(r,50));if(!active(n,id)||!editorDispose){leaveSettings();return;}const finished=action==='activate'?new Promise(r=>{editor.addEventListener('psp-pine-legend-done',r,{once:true});setTimeout(r,30000);}):null;editor.dispatchEvent(new CustomEvent('psp-pine-legend-action',{detail}));await finished;}
 function collapseEditor(){editor.classList.remove('settings-only');editor.hidden=true;resize.hidden=expand.hidden=true;toggle.setAttribute('aria-expanded','false');doc.getElementById('editor-chevron').textContent='⌃';}
 function sizeEditor(value){editor.style.height=Math.max(100,Math.min(win.innerHeight-100,value))+'px';}
 const archiveBridge=createOwnerArchiveBridge({client,readCentral:args=>centralEnabled?requestCentralNativeOlder({client,request,...args}):null});
 let seedRequest=null,lastSeedId=0;
 function cancelSeed(){seedRequest?.abort();seedRequest=null;}
 async function seedHistory(event){
  const m=event.data;if(!Number.isSafeInteger(m.requestId)||m.requestId<=lastSeedId)return;lastSeedId=m.requestId;cancelSeed();
  const n=epoch,id=owner,target=frame,nonce=frameNonce,local=new AbortController();seedRequest=local;
  const alive=()=>active(n,id)&&target===frame&&nonce===frameNonce&&seedRequest===local&&!local.signal.aborted;
  let rows=null;
  try{if(centralEnabled)rows=await requestCentralNativeSeed({client,request,owner:id,isCurrent:alive,query:m.query,signal:local.signal});}catch{}
  if(alive())target.contentWindow.postMessage({type:'psp-central-native-seed-result',nonce,requestId:m.requestId,rows:rows??null},'*');
  if(seedRequest===local)seedRequest=null;
 }
 function olderArchive(event){
  const n=epoch,id=owner,target=frame,nonce=frameNonce,m=event.data;
  return archiveBridge.load({owner:id,requestId:m.requestId,query:m.query,isCurrent:()=>active(n,id)&&target===frame&&nonce===frameNonce,reply:result=>target.contentWindow.postMessage({type:'psp-biquote-archive-result',nonce,requestId:m.requestId,...result},'*')});
 }
 const unifiedRequests=new Map();
 function cancelUnified(pane){const job=unifiedRequests.get(pane);if(job){job.controller.abort();unifiedRequests.delete(pane);}}
 async function unifiedHistory(event,pane,nonce){
  const m=event.data,n=epoch,id=owner,q=m.query;
  if(m.type==='psp-unified-gold-cancel'){if(unifiedRequests.get(pane)?.requestId===m.requestId)cancelUnified(pane);return;}
  if(!Number.isSafeInteger(m.requestId)||m.requestId<1||!q||q.symbol!=='XAUUSD'||!['H1','H2','H3','H4','H6','H8','H12','D1','W1','MN1'].includes(q.target)||!Number.isSafeInteger(q.before)||q.before<=1546300800000||q.before>Date.now()||!Number.isInteger(q.limit)||q.limit<1||q.limit>1000)return;
  cancelUnified(pane);const controller=new AbortController(),job={controller,requestId:m.requestId};unifiedRequests.set(pane,job);
  const alive=()=>active(n,id)&&pane.isConnected&&(pane===frame?frameNonce===nonce:paneNonces.get(pane)===nonce)&&unifiedRequests.get(pane)===job&&!controller.signal.aborted;
  try{
   if(!centralEnabled)throw Error('Central history unavailable');
   const p=await requestAutomaticGoldHistory({client,request,owner:id,isCurrent:alive,signal:controller.signal,query:{symbol:'XAUUSD',target:q.target,start:1546300800000,end:q.before,limit:q.limit,direction:'backward'}});
   if(alive())pane.contentWindow.postMessage({type:'psp-unified-gold-result',nonce,requestId:m.requestId,ok:true,bars:p.bars,before:p.previousCursor?.time??null},'*');
  }catch(e){if(alive())pane.contentWindow.postMessage({type:'psp-unified-gold-result',nonce,requestId:m.requestId,ok:false},'*');}
  finally{if(unifiedRequests.get(pane)===job)unifiedRequests.delete(pane);}
 }
 // Settings of one pane. A tool keeps one look in every pane, so a changed look is passed on at once.
 let workspaceSync=null,workspaceReady=Promise.resolve();
 async function preferences(m,pane,nonce,index){
  const n=epoch,id=owner,alive=()=>active(n,id)&&pane.isConnected&&(pane===frame?frameNonce:paneNonces.get(pane))===nonce,store=suffix=>createOwnerPreferences({storage:win.localStorage,owner:id+suffix,isCurrent:alive}),main=()=>store('');let result;
  await workspaceReady;if(!alive())return;
  try{
   const prefs=index===null?main():store('-pane-'+index);
   if(m.type==='psp-preferences-load'){const value=prefs.load();result={ok:true,value:index===null?value:{...value,drawingDefaults:main().load().drawingDefaults}};}
   else{const value=prefs.save(m.value),looks=JSON.stringify(value.drawingDefaults);result={ok:true,value};
    if(looks!==sharedLooks){sharedLooks=looks;if(index!==null)main().save({...main().load(),drawingDefaults:value.drawingDefaults});for(const other of [frame,...extraFrames])if(other!==pane&&other?.contentWindow)other.contentWindow.postMessage({type:'psp-drawing-defaults',nonce:other===frame?frameNonce:paneNonces.get(other),value:value.drawingDefaults},'*');}
    workspaceSync?.changed();}
  }catch{result={ok:false};}
  if(alive())pane.contentWindow.postMessage({type:'psp-preferences-result',nonce,requestId:m.requestId,...result},'*');
 }
 let sharedLooks=null;
 function chartMessage(event){
  if(granted&&event.origin==='null'&&event.data?.type==='psp-background-alert-request'){
   const pane=[frame,...extraFrames].find(p=>p&&p.contentWindow===event.source),nonce=pane===frame?frameNonce:paneNonces.get(pane),m=event.data;
   if(!pane||!nonce||m.nonce!==nonce||typeof m.requestId!=='string'||m.requestId.length>80)return;
   const n=epoch,id=owner,alive=()=>active(n,id)&&pane.isConnected&&(pane===frame?frameNonce:paneNonces.get(pane))===nonce;
   void backgroundAlertRequest({client,request,base:BASE,key:KEY,owner:id,isCurrent:alive},m).then(result=>{if(alive())pane.contentWindow.postMessage({type:'psp-background-alert-result',nonce,requestId:m.requestId,...result},'*');});return;
  }
  if(granted&&event.origin==='null'&&['psp-unified-gold-request','psp-unified-gold-cancel'].includes(event.data?.type)){
   const pane=[frame,...extraFrames].find(p=>p&&p.contentWindow===event.source),nonce=pane===frame?frameNonce:paneNonces.get(pane);
   if(pane&&nonce&&event.data.nonce===nonce)void unifiedHistory(event,pane,nonce);return;
  }
  if(granted&&event.origin==='null'&&['psp-preferences-load','psp-preferences-save'].includes(event.data?.type)){
   const pane=extraFrames.find(p=>p.contentWindow===event.source),nonce=paneNonces.get(pane);
   if(pane&&paneBridges.has(pane)&&nonce&&event.data.nonce===nonce){
    void preferences(event.data,pane,nonce,extraFrames.indexOf(pane)+2);return;
   }
  }
  if(granted&&event.origin==='null'&&event.data?.type==='psp-stream-want'){const pane=extraFrames.find(p=>p.contentWindow===event.source),nonce=paneNonces.get(pane);if(pane&&nonce&&event.data.nonce===nonce)shareStream(pane,nonce);return;}
  if(granted&&event.origin==='null'&&event.data?.type==='psp-chart-timeframe'){
   const pane=extraFrames.find(p=>p.contentWindow===event.source),nonce=paneNonces.get(pane);
   if(pane&&paneBridges.has(pane)&&nonce&&event.data.nonce===nonce){if(event.data.resolution!==primaryResolution)syncPane(pane);return;}
  }
  if(!granted||!frame||event.source!==frame.contentWindow||event.origin!=='null'||event.data?.nonce!==frameNonce)return;
  if(pineEnabled&&event.data.type==='psp-pine-legend-action'&&typeof event.data.id==='string'&&['settings','source','remove'].includes(event.data.action)){void editorAction(event.data.id,event.data.action);return;}
  if(pineEnabled&&event.data.type==='psp-pine-ready'){pineReady=true;void mountEditor();void mountProtected();return;}
  if(typeof event.data.type==='string'&&(event.data.type==='psp-library'||event.data.type.startsWith('psp-protected-'))){protectedRelay?.message(event.data);return;}
  if(pineEnabled&&event.data.type==='psp-pine-runtime-error'&&typeof event.data.error==='string'){editor.dispatchEvent(new CustomEvent('psp-pine-runtime-error',{detail:event.data.error.slice(0,240)}));return;}
  if(pineEnabled&&event.data.type==='psp-pine-alert'&&event.data.alert&&typeof event.data.alert==='object'){editor.dispatchEvent(new CustomEvent('psp-pine-alert',{detail:event.data.alert}));return;}
  if(pineEnabled&&event.data.type==='psp-pine-result'){const p=pinePending.get(event.data.id);if(p){pinePending.delete(event.data.id);clearTimeout(p.timer);if(event.data.ok===true)p.resolve(event.data.result);else p.reject(Error(typeof event.data.error==='string'?event.data.error.slice(0,400):'Pine execution failed.'));}return;}
  if(event.data.type==='psp-chart-timeframe'&&['1','2','3','5','10','15','20','30','45','60','120','180','240','360','480','720','D','W','M'].includes(event.data.resolution)){primaryResolution=event.data.resolution;for(const pane of extraFrames)syncPane(pane);return;}
  if(event.data.type==='psp-central-native-seed-request'){void seedHistory(event);return;}
  if(event.data.type==='psp-central-native-seed-cancel'){if(event.data.requestId===lastSeedId)cancelSeed();return;}
  if(event.data.type==='psp-biquote-archive-cancel'){archiveBridge.cancel(owner,event.data.requestId);return;}
  if(event.data.type==='psp-biquote-archive-request'){void olderArchive(event);return;}
  if(event.data.type==='psp-archive-view-open'){const q=event.data.query;if(q?.before!=null&&(!centralEnabled||historyDispose))return;if(q&&typeof q.symbol==='string'&&/^[A-Z0-9._-]{1,32}$/.test(q.symbol)&&['1','2','3','5','10','15','20','30','45','60','120','180','240','360','480','720','D','W','M'].includes(q.resolution))openHistory({symbol:q.symbol,resolution:q.resolution,...(q.symbol==='XAUUSD'&&Number.isSafeInteger(q.before)&&q.before>=946684800&&q.before<=Math.floor(Date.now()/1000)?{before:q.before}:{})});return;}
  if(!historyDispose&&event.data.type==='psp-chart-recording'&&typeof event.data.enabled==='boolean'){doc.body.classList.toggle('recording',event.data.enabled);if(event.data.enabled)collapseEditor();}
  if(event.data.type==='psp-chart-theme'&&['light','dark'].includes(event.data.theme))doc.body.dataset.theme=event.data.theme;
  if(['psp-preferences-load','psp-preferences-save'].includes(event.data.type)){void preferences(event.data,frame,frameNonce,null);return;}
 }
 win.addEventListener('message',chartMessage);
 resize.addEventListener('pointerdown',e=>{resizeDrag={y:e.clientY,height:editor.getBoundingClientRect().height};resize.setPointerCapture(e.pointerId);});
 resize.addEventListener('pointermove',e=>{if(resizeDrag)sizeEditor(resizeDrag.height+resizeDrag.y-e.clientY);});
 for(const name of ['pointerup','pointercancel'])resize.addEventListener(name,()=>{resizeDrag=null;});
 resize.addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();sizeEditor(editor.getBoundingClientRect().height+(e.key==='ArrowUp'?30:-30));}});
 expand.onclick=()=>sizeEditor(editor.getBoundingClientRect().height>win.innerHeight*.65?win.innerHeight*.35:win.innerHeight-110);
 const active=(n,id)=>!closed&&n===epoch&&granted&&owner===id&&frame?.isConnected===true;
 function clearExtra(){gridEpoch++;gridAbort?.abort();gridAbort=null;for(const pane of extraFrames){cancelUnified(pane);paneBridges.get(pane)?.dispose();pane.remove();}paneBridges.clear();extraFrames=[];paneNonces.clear();host.dataset.grid='1';if(layout)layout.value='1';if(gridStatus)gridStatus.textContent='';}
 function destroy(message,signIn=false){
  workspaceSync?.close();workspaceSync=null;workspaceReady=Promise.resolve();sharedLooks=null;protectedRelay?.close();protectedRelay=null;protectedOffered=false;pineEnabled=pineReady=false;for(const p of pinePending.values()){clearTimeout(p.timer);p.reject(Error('Workspace closed.'));}pinePending.clear();
  cancelSeed();lastSeedId=0;archiveBridge.reset();clearExtra();if(layout)layout.disabled=true;
  ++epoch;granted=false;for(const pane of unifiedRequests.keys())cancelUnified(pane);centralEnabled=false;primaryResolution=null;if(syncTimeframe)syncTimeframe.checked=false;closeHistory();if(historyToggle)historyToggle.disabled=true;if(layout)layout.disabled=true;owner=null;clearTimeout(timer);abort?.abort();abort=null;checking=false;bridge?.dispose();bridge=null;coordinator?.close();coordinator=null;sharedDrawingSupport=false;editorDispose?.();editorDispose=null;editorLoading=false;frame=null;frameNonce=null;doc.body.classList.remove('recording');host.replaceChildren();editor.replaceChildren();collapseEditor();toggle.disabled=fullscreen.disabled=true;toggle.setAttribute('aria-expanded','false');workspace.hidden=true;panel.hidden=false;state.textContent=message;login.hidden=!signIn;retry.hidden=signIn;
 }
 async function readSession(signal){
  const deadline=AbortSignal.any([signal,AbortSignal.timeout(10000)]);
  let cancel;
  try{
   const transient=e=>e&&(['TimeoutError','AbortError','LockAcquireTimeoutError','TypeError'].includes(e.name)||/signal timed out|lock acquire|timed out|network/i.test(String(e.message||'')));
   const read=async()=>{for(let attempt=0;attempt<2;attempt++){try{const result=await client.auth.getSession();if(!transient(result?.error))return result;if(attempt||deadline.aborted)throw result.error;}catch(e){if(attempt||deadline.aborted||!transient(e))throw e;}}throw Error('Secure session unavailable');};
   return await Promise.race([read().catch(()=>{throw Object.assign(Error('Secure session unavailable. Retry or sign in.'),{sessionTimeout:true});}),new Promise((_,reject)=>{
    cancel=()=>reject(Object.assign(Error('Secure session check timed out. Retry or sign in.'),{sessionTimeout:true}));
    if(deadline.aborted)cancel();else deadline.addEventListener('abort',cancel,{once:true});
   })]);
  }finally{if(cancel)deadline.removeEventListener('abort',cancel);}
 }
 async function call(mode,nonce,signal,sessionResult){
  const {data,error}=sessionResult??await readSession(signal);const session=data?.session;if(error||!session?.access_token||!session.user?.id||session.user.is_anonymous)throw Object.assign(Error('Sign in required'),{signIn:true});
  let r;for(let attempt=0;attempt<2;attempt++){try{r=await request(API,{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({mode,...(nonce?{nonce}:{})}),cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(attempt?20000:15000)])});if(attempt===0&&[502,503,504].includes(r.status)&&!signal.aborted)continue;break;}catch(e){if(signal.aborted)throw e;if(attempt===1||!['TimeoutError','AbortError','TypeError'].includes(e?.name))throw Object.assign(Error('Secure chart connection unavailable. Retry or sign in.'),{sessionTimeout:true});}}
  if(!r.ok)throw Object.assign(Error(r.status===401||r.status===403?'Access denied. This workspace is private.':'Secure workspace temporarily unavailable.'),{signIn:r.status===401});
  const payload=await r.json();return {id:session.user.id,payload};
 }
 async function heartbeat(){
  if(closed||!granted||checking)return;
  checking=true;const n=epoch,id=owner,local=new AbortController();abort=local;
  try{const {id:actual,payload}=await call('check',null,local.signal);if(!active(n,id))return;if(actual!==id||payload.allowed!==true)throw Error('Access revoked.');timer=setTimeout(heartbeat,15000);}
  catch(e){if(n===epoch&&!closed)destroy(e.message||'Access revoked.',!!e.signIn);}
  finally{if(n===epoch)checking=false;}
 }
 async function start(){
  destroy('Checking secure access…');retry.hidden=true;
  if(closed)return;
  const n=epoch,local=new AbortController();abort=local;
  try{
   const nonce=win.crypto.randomUUID();const {id,payload}=await call('workspace',nonce,local.signal);
   if(n!==epoch||closed)return;
   if(!validWorkspace(payload,nonce))throw Error('Invalid protected workspace response.');
   owner=id;granted=true;workspaceSync=createWorkspaceSync({client,owner:id,storage:win.localStorage,shellKey:shellKey(),isCurrent:()=>active(n,id)});workspaceReady=workspaceSync.pull().catch(()=>{});centralEnabled=payload.centralHistoryAvailable===true;protectedOffered=payload.protectedIndicators===true;frameNonce=nonce;pineEnabled=payload.html.includes('<meta name="psp-pine-runtime-v1" content="1">');sharedDrawingSupport=payload.html.includes('psp-shared-drawings-v1');streamSharing=payload.html.includes('psp-shared-stream-v1');
   frame=doc.createElement('iframe');frame.title='Private PipSePaisa Advanced Charts';frame.setAttribute('sandbox','allow-scripts allow-popups');frame.setAttribute('allowfullscreen','');frame.referrerPolicy='no-referrer';
   host.append(frame);
   if(sharedDrawingSupport)coordinator=createDrawingCoordinator({store:createDrawingStore(client),owner:id,isCurrent:()=>active(n,id)});
   bridge=prepare({frame,client,owner:id,isCurrent:()=>active(n,id),nonce,coordinator,sourceUrl:new URL('/advanced-chart-preview/',win.location.href).href,windowObject:win});
   panel.hidden=true;workspace.hidden=false;frame.srcdoc=payload.html;toggle.disabled=fullscreen.disabled=false;if(historyToggle)historyToggle.disabled=false;if(layout)layout.disabled=false;
   timer=setTimeout(heartbeat,15000);void restoreShell();
  }catch(e){if(n===epoch&&!closed){destroy(e.message||'Secure workspace unavailable.',!!e.signIn);if(e.sessionTimeout){login.hidden=false;retry.hidden=false;}}}
 }
 // One provider connection for the whole workspace: the first chart serves the others through a private port.
 function shareStream(pane,nonce){if(!streamSharing||!frame?.contentWindow||!pane.contentWindow)return;const channel=new win.MessageChannel();frame.contentWindow.postMessage({type:'psp-stream-serve',nonce:frameNonce},'*',[channel.port1]);pane.contentWindow.postMessage({type:'psp-stream-join',nonce},'*',[channel.port2]);}
 async function changeGrid(){
  if(!granted||closed||historyDispose||!layout||!gridStatus)return;
  const count=Number(layout.value);if(![1,2,4].includes(count))return;
  clearExtra();layout.value=String(count);
  if(count===1){saveShell();return;}
  const n=epoch,id=owner,revision=gridEpoch,controller=new AbortController();gridAbort=controller;layout.disabled=true;
  const valid=()=>active(n,id)&&revision===gridEpoch&&!controller.signal.aborted;
  gridStatus.textContent='Opening independent analysis panes…';
  try{
   const sessionResult=await readSession(controller.signal);if(!valid())return;
   const requests=Array.from({length:count-1},async()=>{const nonce=win.crypto.randomUUID(),result=await call('workspace',nonce,controller.signal,sessionResult);return {nonce,...result};});
   const candidates=await Promise.all(requests);if(!valid())return;
   for(let i=1;i<count;i++){
    const {nonce,id:actual,payload}=candidates[i-1];
    if(!valid())return;
    if(actual!==id||!validWorkspace(payload,nonce))throw Error('Additional pane authorization failed');
    const pane=doc.createElement('iframe');pane.title='Analysis chart '+(i+1);pane.setAttribute('sandbox','allow-scripts allow-popups');pane.referrerPolicy='no-referrer';const shared=sharedDrawingSupport&&payload.html.includes('psp-shared-drawings-v1')&&coordinator;pane.dataset.analysisOnly=String(!shared);pane.name='psp-extra-chart';
    // Secondary panes receive drawing-only ports and separately scoped preferences, never credentials.
    extraFrames.push(pane);paneNonces.set(pane,nonce);pane.addEventListener('load',()=>{if(valid())syncPane(pane);},{once:true});host.append(pane);if(shared)paneBridges.set(pane,prepare({frame:pane,client,owner:id,isCurrent:()=>active(n,id)&&paneNonces.get(pane)===nonce&&pane.isConnected,nonce,coordinator,sourceUrl:new URL('/advanced-chart-preview/',win.location.href).href,windowObject:win}));pane.srcdoc=payload.html;
   }
   if(valid()){host.dataset.grid=String(count);gridStatus.textContent=paneBridges.size===extraFrames.length?'Drawings shared by symbol · saved privately.':'Primary chart saves drawings; additional panes are analysis-only.';saveShell();}
  }catch(e){if(valid()){clearExtra();gridStatus.textContent='Additional charts unavailable; primary chart retained.';}}
  finally{if(active(n,id)&&(!gridAbort||gridAbort===controller)){layout.disabled=!!historyDispose;gridAbort=null;}}
 }
 if(layout)layout.onchange=()=>void changeGrid();
 toggle.onclick=async()=>{
  if(!granted||editorLoading)return;
  if(!editor.hidden){collapseEditor();return;}
  editor.hidden=false;resize.hidden=expand.hidden=false;toggle.setAttribute('aria-expanded','true');doc.getElementById('editor-chevron').textContent='⌄';
  await mountEditor();
 };
 async function mountEditor(){if(!granted||editorLoading||editorDispose||pineEnabled&&!pineReady)return;const n=epoch,id=owner;editorLoading=true;editor.textContent='Opening private editor…';try{const mod=pineEnabled?await import('/development/pine-workspace/runtime-workspace.mjs?v=10-library'):await loadEditor();if(!active(n,id))return;editor.replaceChildren();const args={client,owner:id,isCurrent:()=>active(n,id),requestPine:pineRequest};const dispose=pineEnabled?await mod.mountPrivatePineRuntime(editor,args):await mod.mountPrivateScriptStorage(editor,args);if(!active(n,id)){dispose();return;}editorDispose=dispose;}catch{if(active(n,id))editor.textContent='Private editor unavailable. Reopen to retry.';}finally{if(n===epoch)editorLoading=false;}}

 fullscreen.onclick=async()=>{if(!granted)return;try{if(doc.fullscreenElement)await doc.exitFullscreen();else await workspace.requestFullscreen();}catch{}};
 retry.onclick=()=>void start();
 const visible=()=>{if(doc.hidden)void workspaceSync?.flush();if(!doc.hidden&&granted){clearTimeout(timer);void heartbeat();}};
 doc.addEventListener('visibilitychange',visible);
 authSubscription=client.auth.onAuthStateChange?.((event,session)=>{if(event==='SIGNED_OUT'||(granted&&session?.user?.id!==owner))destroy('Sign in required.',true);else if(event==='TOKEN_REFRESHED'&&granted){clearTimeout(timer);setTimeout(()=>void heartbeat(),0);}})?.data?.subscription;
 function dispose(){if(closed)return;closed=true;destroy('Workspace closed.');authSubscription?.unsubscribe();doc.removeEventListener('visibilitychange',visible);win.removeEventListener('message',chartMessage);}
 win.addEventListener('pagehide',dispose,{once:true});void start();return {dispose,start};
}
if(typeof window!=='undefined'&&window.supabase?.createClient){const client=window.supabase.createClient(BASE,KEY,{auth:{storageKey:'pipsepaisa-user-auth-v2',persistSession:true,autoRefreshToken:true}});mountOwnerChart({client});}
else if(typeof document!=='undefined'){document.getElementById('access-state').textContent='Secure authentication unavailable. Reopen this page.';}
