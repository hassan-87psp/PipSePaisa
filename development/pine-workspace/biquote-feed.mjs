// Biquote public read-only feed. Never send user identity or indicator code to this service.
import '../../advanced-chart-preview/biquote-core.js';
const {intervals,symbolName,normalizeTick,applyTick,isFreshQuote,createBiquoteRest,createBiquoteStream}=globalThis.PSPBiquoteCore;
export {intervals,normalizeTick,applyTick,isFreshQuote};
export function createBiquoteFeed({fetcher=fetch,signalR,clock=Date.now}={}){
 const rest=createBiquoteRest({fetcher,clock});
 const subscribe=createBiquoteStream({signalR,clock,automaticReconnect:true});
 return {...rest,subscribe};
}
