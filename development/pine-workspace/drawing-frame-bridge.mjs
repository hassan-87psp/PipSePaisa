// Parent of the isolated chart iframe. No credential or account ID crosses the port.
import {bindDrawingPort} from './drawing-port.mjs';
import {createDrawingStore} from './drawing-store.mjs';
export function prepareDrawingFrame({frame,client,owner,isCurrent,windowObject=window,nonce=crypto.randomUUID()}){
 if(!frame||!owner||typeof isCurrent!=='function')throw Error('Invalid drawing frame');
 const store=createDrawingStore(client);
 let disposed=false,binding=null,channel=null,attached=false;
 const current=()=>!disposed&&isCurrent()&&frame.isConnected;
 const url=new URL(frame.src,windowObject.location.href);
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
