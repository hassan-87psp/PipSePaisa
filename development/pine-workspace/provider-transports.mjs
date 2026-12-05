// Reusable transport boundaries. Generic WebSocket code never selects a provider endpoint.
import {requireEligible,registry} from './provider-registry.mjs';
export function createWebSocketTransport({url,Socket=globalThis.WebSocket,decode=JSON.parse,onMessage=()=>{},onState=()=>{},onError=()=>{},onOpen=()=>{},onHeartbeat=()=>{},signal,timeoutMs=8000,maxBytes=65536,maxBufferedBytes=65536,retries=3,backoffMs=250,localFixture=false}={}){
 const endpoint=new URL(url);
 if(endpoint.username||endpoint.password||endpoint.search||endpoint.hash||!(endpoint.protocol==='wss:'||localFixture&&endpoint.protocol==='ws:'&&['127.0.0.1','localhost','[::1]'].includes(endpoint.hostname))||typeof Socket!=='function'||![timeoutMs,maxBytes,maxBufferedBytes,backoffMs].every(x=>Number.isSafeInteger(x)&&x>0)||maxBytes>1048576||maxBufferedBytes>1048576||timeoutMs>30000||!Number.isInteger(retries)||retries<0||retries>5)throw Error('Invalid transport configuration');
 // Only local fixtures currently have an authorized transport session. Future provider factory must inject an authoritative approved session.
 if(!localFixture||!['127.0.0.1','localhost','[::1]'].includes(endpoint.hostname))throw Error('WebSocket provider activation not authorized');
 let socket=null,generation=0,state='disconnected',closed=false,retry=null,deadline=null,attempt=0,startPromise=null,settle=null;
 function status(s){state=s;onState(s);}
 function clear(){clearTimeout(retry);clearTimeout(deadline);retry=deadline=null;}
 function send(message){if(closed||!socket||socket.readyState!==1)throw Error('WebSocket not connected');if(typeof message!=='string'||new TextEncoder().encode(message).byteLength>maxBytes||socket.bufferedAmount>maxBufferedBytes)throw Error('WebSocket buffer limit');socket.send(message);}
 function start(){
  if(closed||signal?.aborted)return Promise.reject(Error('WebSocket disposed'));
  if(startPromise)return startPromise;
  if(state==='connected')return Promise.resolve();
  const g=++generation;status(attempt?'reconnecting':'connecting');
  let resolve,reject;startPromise=new Promise((a,b)=>{resolve=a;reject=b;});const promise=startPromise;
  settle=(e)=>{if(!settle)return;settle=null;startPromise=null;clearTimeout(deadline);deadline=null;e?reject(e):resolve();};
  try{socket=new Socket(endpoint.href);}catch{settle(Error('WebSocket initialization failed'));status('unavailable');return promise;}
  const ws=socket,valid=()=>!closed&&g===generation&&socket===ws;
  const lost=()=>{if(!valid())return;socket=null;clearTimeout(deadline);deadline=null;if(settle)settle(Error('WebSocket disconnected'));status('disconnected');if(attempt<retries){attempt++;retry=setTimeout(()=>{retry=null;void start().catch(()=>{});},Math.min(30000,backoffMs*2**(attempt-1)));}else status('unavailable');};
  ws.addEventListener('open',()=>{if(!valid())return;status('connected');if(settle)settle();try{onOpen({send});}catch{onError('subscription-hook-error');ws.close();}});
  ws.addEventListener('message',event=>{if(!valid())return;try{if(typeof event.data!=='string'||new TextEncoder().encode(event.data).byteLength>maxBytes)throw Error('Invalid message');const value=decode(event.data);if(value===undefined)throw Error('Invalid message');if(value?.type==='heartbeat')onHeartbeat(value);else onMessage(value);}catch{onError('invalid-message');}});
  ws.addEventListener('error',()=>{if(valid())onError('network-error');});
  ws.addEventListener('close',lost);
  deadline=setTimeout(()=>{if(!valid())return;onError('timeout');try{ws.close();}catch{}lost();},timeoutMs);
  return promise;
 }
 async function disconnect(){generation++;clear();if(settle)settle(Error('WebSocket cancelled'));const ws=socket;socket=null;if(ws&&ws.readyState<2)ws.close();attempt=0;if(!closed)status('disconnected');}
 async function dispose(){if(closed)return;closed=true;signal?.removeEventListener('abort',abort);await disconnect();status('disposed');}
 function abort(){void dispose();}
 signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)void dispose();
 return Object.freeze({connect:start,send,subscribe:hook=>hook({send}),unsubscribe:hook=>hook({send}),disconnect,dispose,state:()=>state});
}
// Configuration boundary only. Provider session dialect and security profile must be issued by authorized provider.
export function validateFixConfiguration(p){
 if(!p||typeof p.provider!=='string')throw Error('Invalid FIX configuration');
 const definition=registry.get(p.provider);if(!definition.transports.includes('fix'))throw Error('Unsupported FIX capability');
 if(!['FIX.4.2','FIX.4.4','FIXT.1.1'].includes(p.version)||typeof p.host!=='string'||!/^[A-Za-z0-9.-]{1,253}$/.test(p.host)||!Number.isInteger(p.port)||p.port<1||p.port>65535||!['senderRef','targetRef','credentialRef','sessionProfileRef','networkProfileRef'].every(k=>typeof p[k]==='string'&&/^[A-Z][A-Z0-9_]{2,79}$/.test(p[k]))||!Number.isInteger(p.heartbeatSeconds)||p.heartbeatSeconds<1||p.heartbeatSeconds>300||p.security!=='provider-approved-tls-or-private-network')throw Error('Incomplete FIX configuration');
 return Object.freeze({provider:p.provider,version:p.version,host:p.host,port:p.port,heartbeatSeconds:p.heartbeatSeconds,senderRef:p.senderRef,targetRef:p.targetRef,credentialRef:p.credentialRef,sessionProfileRef:p.sessionProfileRef,networkProfileRef:p.networkProfileRef,security:p.security});
}
export function prepareFixSession(config,instrument){const p=validateFixConfiguration(config);requireEligible(p.provider,{use:'stream',instrument});throw Error('Authorized provider-specific FIX session driver not installed');}
