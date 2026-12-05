// Internal server adapter factory. The only operational exception is the pre-existing Biquote display feed.
// No caller-supplied permissions, credentials or browser flags can activate another feed.
import './biquote-feed.mjs';
import {registry,requireEligible} from './provider-registry.mjs';
export const marketData=globalThis.PSPMarketData;
export function createProviderAdapter(id,{use='display',instrument,fetcher,signalR,clock}={}){
 const p=registry.get(id);
 if(id==='biquote'&&p.activation==='existing-only'&&['display','quote','history','stream','catalogue'].includes(use)){
  if(instrument!=null)globalThis.PSPBiquoteCore.symbolName(instrument);
  return marketData.createExistingBiquoteAdapter({fetcher,signalR,clock,automaticReconnect:true});
 }
 requireEligible(id,{use,instrument});
 throw Error('Provider adapter not implemented or authorized');
}
