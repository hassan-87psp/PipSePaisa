// Parent of the isolated chart iframe. No credential or account ID crosses the port.
import {bindDrawingPort,createDrawingPortClient} from './owner-drawing-port.mjs?v=3-position-tools';
import {createDrawingStore} from './owner-drawing-store.mjs?v=17-position-tools';
export function prepareDrawingFrame({frame,client,owner,isCurrent,windowObject=window,nonce=crypto.randomUUID(),sourceUrl=frame?.src,coordinator=null}){
 if(!frame||!owner||typeof isCurrent!=='function')throw Error('Invalid drawing frame');
 const store=coordinator?coordinator.connect():createDrawingStore(client);
 let disposed=false,binding=null,channel=null,attached=false;
 const current=()=>!disposed&&isCurrent()&&frame.isConnected;
 const url=new URL(sourceUrl,windowObject.location.href);
 if(url.origin!==windowObject.location.origin||url.pathname!=='/advanced-chart-preview/')throw Error('Unexpected chart URL');
 url.hash='drawing='+encodeURIComponent(nonce);
 async function receive(event){
  if(!current()||attached||event.source!==frame.contentWindow||event.origin!=='null'||event.data?.type!=='psp-drawing-ready'||event.data?.nonce!==nonce)return;
  attached=true;
  channel=new MessageChannel();
  try{
   const candidate=await bindDrawingPort({port:channel.port1,store,owner,isCurrent:current});
   if(!current()){candidate.close();channel.port2.close();return;}
   binding=candidate;
   // Opaque sandbox cannot be addressed by a tuple origin; source and nonce were checked.
   frame.contentWindow.postMessage({type:'psp-drawing-connect',nonce},'*',[channel.port2]);
  }catch(e){channel.port1.close();channel.port2.close();}
 }
 windowObject.addEventListener('message',receive);
 function dispose(){if(disposed)return;disposed=true;windowObject.removeEventListener('message',receive);binding?.close();channel?.port1.close();}
 return {url:url.href,dispose};
}

export function connectDrawingFrame({windowObject=window,timeoutMs=10000}={}){
 const nonce=new URLSearchParams(windowObject.location.hash.slice(1)).get('drawing');
 if(!nonce||windowObject.parent===windowObject)return Promise.reject(Error('Cloud drawing connection unavailable'));
 const origin=windowObject.location.origin;
 return new Promise((resolve,reject)=>{
  const cleanup=()=>{clearTimeout(timer);windowObject.removeEventListener('message',receive);};
  const timer=setTimeout(()=>{cleanup();reject(Error('Cloud drawing connection timed out'));},timeoutMs);
  function receive(e){
   if(e.source!==windowObject.parent||e.origin!==origin||e.data?.type!=='psp-drawing-connect'||e.data?.nonce!==nonce||e.ports?.length!==1)return;
   cleanup();resolve(createDrawingPortClient(e.ports[0]));
  }
  windowObject.addEventListener('message',receive);
  windowObject.parent.postMessage({type:'psp-drawing-ready',nonce},origin);
 });
}
