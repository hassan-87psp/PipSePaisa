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

// Authoritative server-side parallel factory. Only legacy Biquote is eligible today.
export function createParallelProviderManager(options={}){
 return globalThis.PSPParallelMarket.createManager({definitions:registry.list().map(p=>({id:p.id,maxConnections:p.limits.connections??1,requestsPerMinute:p.limits.requestsPerMinute??120,resolve:symbol=>{
  if(p.id==='biquote'){globalThis.PSPBiquoteCore.symbolName(symbol);if(!Object.hasOwn(p.instruments,symbol))throw Error('Unverified Biquote instrument');return {instrument:'BIQUOTE:'+symbol,providerSymbol:symbol};}
  if(!Object.hasOwn(p.instruments,symbol))throw Error('Unsupported instrument');return {instrument:symbol,providerSymbol:p.instruments[symbol]};
 }})),authorize:(id,use,symbol)=>{const p=registry.get(id);if(p.activation==='existing-only'&&id==='biquote'&&['stream','history','quote','catalogue'].includes(use))return;requireEligible(id,{use:use==='quote'||use==='catalogue'?'display':use,instrument:symbol});},create:id=>createProviderAdapter(id,options)});
}

// Server factory never accepts caller-supplied eligibility decisions. Future candidates require
// independent provider registry approval and verified contract equivalence before inclusion.
export function createEligibleProviderRouter(options={}){
 return globalThis.PSPProviderSelection.createExistingBiquoteRouter({...options,automaticReconnect:true});
}
