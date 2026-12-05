import {prepareDrawingFrame} from './owner-drawing-bridge.mjs';
const API='https://pipsepaisa-api.vercel.app/api/private-chart';
const BASE='https://etfolhinohgmskbfjoyh.supabase.co';
const KEY='sb_publishable_LgmfuH2ePiY8fxNGs7nTTA_FSS_oPBw';
export function mountOwnerChart({client,request=fetch,doc=document,win=window,prepare=prepareDrawingFrame,loadEditor=()=>import('/development/pine-workspace/storage-only.mjs?v=1')}={}){
 const panel=doc.getElementById('access-panel'),state=doc.getElementById('access-state'),login=doc.getElementById('login'),retry=doc.getElementById('retry-access'),workspace=doc.getElementById('owner-workspace'),host=doc.getElementById('private-chart-host'),editor=doc.getElementById('private-editor'),toggle=doc.getElementById('pine-toggle'),fullscreen=doc.getElementById('workspace-fullscreen');
 let epoch=0,granted=false,owner=null,bridge=null,editorDispose=null,frame=null,timer=null,closed=false,checking=false,abort=null,authSubscription=null,editorLoading=false;
 const active=(n,id)=>!closed&&n===epoch&&granted&&owner===id&&frame?.isConnected===true;
 function destroy(message,signIn=false){
  ++epoch;granted=false;owner=null;clearTimeout(timer);abort?.abort();abort=null;checking=false;bridge?.dispose();bridge=null;editorDispose?.();editorDispose=null;editorLoading=false;frame=null;host.replaceChildren();editor.replaceChildren();editor.hidden=true;toggle.disabled=fullscreen.disabled=true;toggle.setAttribute('aria-expanded','false');workspace.hidden=true;panel.hidden=false;state.textContent=message;login.hidden=!signIn;retry.hidden=signIn;
 }
 async function call(mode,nonce,signal){
  const {data,error}=await client.auth.getSession();const session=data?.session;if(error||!session?.access_token||!session.user?.id||session.user.is_anonymous)throw Object.assign(Error('Sign in required'),{signIn:true});
  const r=await request(API,{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({mode,...(nonce?{nonce}:{})}),cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(15000)])});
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
   if(typeof payload.html!=='string'||payload.html.length>500000||!payload.html.includes('psp-drawing-nonce'))throw Error('Invalid protected workspace response.');
   owner=id;granted=true;
   frame=doc.createElement('iframe');frame.title='Private PipSePaisa Advanced Charts';frame.setAttribute('sandbox','allow-scripts allow-popups');frame.setAttribute('allowfullscreen','');frame.referrerPolicy='no-referrer';
   host.append(frame);
   bridge=prepare({frame,client,owner:id,isCurrent:()=>active(n,id),nonce,sourceUrl:new URL('/advanced-chart-preview/',win.location.href).href,windowObject:win});
   frame.srcdoc=payload.html;panel.hidden=true;workspace.hidden=false;toggle.disabled=fullscreen.disabled=false;
   timer=setTimeout(heartbeat,15000);
  }catch(e){if(n===epoch&&!closed)destroy(e.message||'Secure workspace unavailable.',!!e.signIn);}
 }
 toggle.onclick=async()=>{
  if(!granted||editorLoading)return;
  if(!editor.hidden){editor.hidden=true;toggle.setAttribute('aria-expanded','false');return;}
  editor.hidden=false;toggle.setAttribute('aria-expanded','true');
  if(editorDispose)return;
  const n=epoch,id=owner;editorLoading=true;editor.textContent='Opening private editor…';
  try{const mod=await loadEditor();if(!active(n,id))return;editor.replaceChildren();const dispose=await mod.mountPrivateScriptStorage(editor,{client,owner:id,isCurrent:()=>active(n,id)});if(!active(n,id)){dispose();return;}editorDispose=dispose;}
  catch{if(active(n,id))editor.textContent='Private script storage unavailable.';}finally{if(n===epoch)editorLoading=false;}
 };
 fullscreen.onclick=async()=>{if(!granted)return;try{if(doc.fullscreenElement)await doc.exitFullscreen();else await workspace.requestFullscreen();}catch{}};
 retry.onclick=()=>void start();
 const visible=()=>{if(!doc.hidden&&granted){clearTimeout(timer);void heartbeat();}};
 doc.addEventListener('visibilitychange',visible);
 authSubscription=client.auth.onAuthStateChange?.((event,session)=>{if(event==='SIGNED_OUT'||(granted&&session?.user?.id!==owner))destroy('Sign in required.',true);else if(event==='TOKEN_REFRESHED'&&granted){clearTimeout(timer);setTimeout(()=>void heartbeat(),0);}})?.data?.subscription;
 function dispose(){if(closed)return;closed=true;destroy('Workspace closed.');authSubscription?.unsubscribe();doc.removeEventListener('visibilitychange',visible);}
 win.addEventListener('pagehide',dispose,{once:true});void start();return {dispose,start};
}
if(typeof window!=='undefined'&&window.supabase?.createClient){const client=window.supabase.createClient(BASE,KEY,{auth:{storageKey:'pipsepaisa-user-auth-v2',persistSession:true,autoRefreshToken:true}});mountOwnerChart({client});}
else if(typeof document!=='undefined'){document.getElementById('access-state').textContent='Secure authentication unavailable. Reopen this page.';}
