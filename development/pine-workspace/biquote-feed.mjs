// Biquote public read-only feed. Never send user identity or indicator code to this service.
import '../../advanced-chart-preview/biquote-core.js';
const {intervals,symbolName,normalizeTick,applyTick,isFreshQuote,createBiquoteRest}=globalThis.PSPBiquoteCore;
export {intervals,normalizeTick,applyTick,isFreshQuote};
const base='https://biquote.io';
export function createBiquoteFeed({fetcher=fetch,signalR,clock=Date.now}={}){
 const rest=createBiquoteRest({fetcher,clock});
 async function subscribe(symbol,{onTick,onStatus=()=>{},onResync=()=>{}}){
  symbolName(symbol);if(!signalR)throw new Error('SignalR client unavailable');
  const connection=new signalR.HubConnectionBuilder().withUrl(base+'/hubs/tick',{withCredentials:false}).withAutomaticReconnect([0,2000,10000,30000]).build();
  let closed=false,last=-Infinity;
  connection.on('ReceiveTick',raw=>{if(closed)return;const tick=normalizeTick(raw,symbol);if(!tick||tick.time<last)return;last=tick.time;onTick(tick);});
  connection.onreconnecting(()=>{if(!closed)onStatus('reconnecting');});
  connection.onreconnected(async()=>{if(closed)return;try{await connection.invoke('Subscribe',[symbol]);await onResync();if(!closed)onStatus('connected');}catch{if(!closed)onStatus('error');}});
  connection.onclose(()=>{if(!closed)onStatus('disconnected');});
  try{await connection.start();await connection.invoke('Subscribe',[symbol]);onStatus('connected');}
  catch(e){closed=true;await connection.stop().catch(()=>{});throw e;}
  return async()=>{if(closed)return;closed=true;await connection.stop();};
 }
 return {...rest,subscribe};
}
