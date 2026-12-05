// Server-side policy foundation. No network, secrets, user input overrides or feed activation here.
import {providerDefinitions} from './provider-evidence.mjs';
const costFields=Object.freeze(['monthly','deposit','tradingVolume','annual','mandatoryUpgrade','commercialLicense','historyPackage','streamPackage','mandatoryConversion','additionalInfrastructure']);
const uses=Object.freeze(['display','cache','storage','derived','indicator','redistribute','history','stream']);
const own=(o,k)=>Object.hasOwn(o,k);
function freeze(o){if(o&&typeof o==='object'&&!Object.isFrozen(o)){Object.values(o).forEach(freeze);Object.freeze(o);}return o;}
const finiteOrNull=v=>v===null||(typeof v==='number'&&Number.isFinite(v)&&v>=0);
const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const url=v=>{try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password&&!u.searchParams.has('token')&&!u.searchParams.has('key');}catch{return false;}};
export function validateProvider(p){
 if(!p||typeof p!=='object'||! /^[a-z][a-z0-9-]{1,63}$/.test(p.id)||typeof p.name!=='string'||!p.name.trim()||![p.website,p.docs,p.terms].every(url)||!date(p.verifiedAt)||!date(p.reviewBy)||p.reviewBy<p.verifiedAt)throw Error('Invalid provider identity/evidence');
 if(!Array.isArray(p.assetClasses)||p.assetClasses.some(x=>typeof x!=='string'||!x)||!Array.isArray(p.transports)||p.transports.some(x=>!['rest','signalr','websocket','http-stream','fix','itch','java','jforex','forexconnect'].includes(x))||![true,false,null].includes(p.streaming)||![true,false,null].includes(p.history)||!p.instruments||typeof p.instruments!=='object'||Array.isArray(p.instruments)||Object.entries(p.instruments).some(([k,v])=>!/^[A-Z0-9:._-]{1,80}$/.test(k)||typeof v!=='string'||! /^[A-Z0-9:._/-]{1,80}$/.test(v)))throw Error('Invalid instruments');
 if(!p.auth||!['none','unknown','institutional','account','bearer','api-key'].includes(p.auth.type)||!Array.isArray(p.auth.refs)||p.auth.refs.some(x=>typeof x!=='string'||! /^[A-Z][A-Z0-9_]{2,79}$/.test(x))||p.auth.type!=='none'&&p.auth.type!=='unknown'&&(!p.auth.refs.length||p.auth.serverOnly!==true)||p.auth.type==='none'&&p.auth.refs.length)throw Error('Invalid credential reference');
 if(!p.cost||!costFields.every(k=>own(p.cost,k)&&finiteOrNull(p.cost[k]))||!['ongoing','trialOnly'].every(k=>[true,false,null].includes(p.cost[k]))||p.cost.monthly!==null&&!/^[A-Z]{3}$/.test(p.cost.currency))throw Error('Invalid cost');
 if(!p.limits||!['requestsPerMinute','connections','subscriptions','historicalBars'].every(k=>own(p.limits,k)&&(p.limits[k]===null||Number.isSafeInteger(p.limits[k])&&p.limits[k]>0)))throw Error('Invalid rate limits');
 if(!p.permissions||!uses.every(k=>{const x=p.permissions[k];return x&&['unknown','pending','conditional','approved','denied'].includes(x.status)&&(x.evidence===null||url(x.evidence))&&(x.expires===null||date(x.expires))&&(x.status!=='approved'||url(x.evidence)&&date(x.expires));}))throw Error('Invalid permission');
 if(!['disabled','existing-only','eligible','active'].includes(p.activation)||!['verified','documented','credentials-required','unverified','research-incomplete'].includes(p.technical)||!['pending','conditional','approved','rejected','rejected-standard-plan','rejected-free-plan','rejected-standard-license'].includes(p.approval))throw Error('Invalid status');
 if(p.activation==='existing-only'&&p.id!=='biquote')throw Error('Legacy exception restricted');
 if(p.regions!==null&&(!Array.isArray(p.regions)||!p.regions.length||p.regions.some(x=>! /^[A-Z]{2}$/.test(x))))throw Error('Invalid regions');
 return p;
}
export function buildRegistry(defs){
 if(!Array.isArray(defs))throw Error('Invalid registry');
 const map=new Map();
 for(const row of defs){const p=freeze(structuredClone(validateProvider(row)));if(map.has(p.id))throw Error('Duplicate provider');map.set(p.id,p);}
 return Object.freeze({get(id){if(!map.has(id))throw Error('Unknown provider');return map.get(id);},list(){return Object.freeze([...map.values()]);}});
}
export const registry=buildRegistry(providerDefinitions);
export function zeroCost(p){
 const reasons=[];
 for(const k of costFields)if(p.cost[k]!==0)reasons.push(p.cost[k]===null?'unknown-'+k:'nonzero-'+k);
 if(p.cost.ongoing!==true||p.cost.trialOnly!==false)reasons.push('not-confirmed-ongoing');
 return reasons;
}
// This pure evaluator is also used for synthetic tests. Actual registry lookup below never accepts caller-supplied provider records.
export function evaluateDefinition(p,{use,instrument,region,now=new Date(),ownerAuthorized=false,credentialRefs=[],serverReady=false,requestedPerMinute=1,connections=1,subscriptions=1,historyBars=1}={}){
 validateProvider(p);
 const reasons=zeroCost(p);
 if(!Array.isArray(credentialRefs)||credentialRefs.some(x=>typeof x!=='string'))return Object.freeze({eligible:false,reasons:Object.freeze(['invalid-credential-reference-state'])});
 if(!uses.includes(use))reasons.push('unknown-use');
 if(!own(p.instruments,instrument))reasons.push('unsupported-or-unverified-instrument');
 if(p.technical!=='verified')reasons.push('technical-not-verified');
 if(p.approval!=='approved')reasons.push('approval-not-verified');
 if(!['eligible','active'].includes(p.activation))reasons.push('activation-disabled');
 if(ownerAuthorized!==true)reasons.push('owner-authorization-required');
 if(p.auth.type==='unknown'||p.auth.serverOnly&&serverReady!==true||p.auth.refs.some(k=>!credentialRefs.includes(k)))reasons.push('credentials-or-infrastructure-unready');
 if(!date(p.reviewBy)||!(now instanceof Date)||!Number.isFinite(now.getTime())||now.toISOString().slice(0,10)>p.reviewBy||now.toISOString().slice(0,10)<p.verifiedAt)reasons.push('review-expired-or-invalid');
 if(!p.regions||!p.regions.includes(region))reasons.push('region-unverified');
 for(const [k,n] of [['requestsPerMinute',requestedPerMinute],['connections',connections],['subscriptions',subscriptions]])if(!Number.isSafeInteger(n)||n<1||p.limits[k]===null||n>p.limits[k])reasons.push('limit-'+k);
 if(use==='stream'&&p.streaming!==true||use==='history'&&p.history!==true)reasons.push('capability-unverified');
 if(use==='history'&&(!Number.isSafeInteger(historyBars)||historyBars<1||p.limits.historicalBars===null||historyBars>p.limits.historicalBars))reasons.push('limit-historicalBars');
 const grant=uses.includes(use)?p.permissions[use]:null;
 if(!grant||grant.status!=='approved'||!grant.evidence||!date(grant.expires)||!(now instanceof Date)||!Number.isFinite(now.getTime())||now.toISOString().slice(0,10)>grant.expires)reasons.push('permission-not-verified');
 return Object.freeze({eligible:!reasons.length,reasons:Object.freeze(reasons)});
}
export function evaluateProvider(id,request){return evaluateDefinition(registry.get(id),request);}
// Only a trusted server integration may construct this guard with authoritative state, never HTTP request parameters.
// Currently no approved new providers exist; do not add a public activation API.
// Authoritative deployment policy is deliberately empty until a reviewed provider approval is committed.
const trustedActivation=Object.freeze(Object.create(null));
export function requireEligible(id,{use,instrument,requestedPerMinute=1,connections=1,subscriptions=1,historyBars=1}={}){const provider=registry.get(id);const trusted=trustedActivation[id];if(!trusted)throw Error('Provider ineligible: no authorized server activation');const verdict=evaluateDefinition(provider,{use,instrument,requestedPerMinute,connections,subscriptions,historyBars,...trusted,now:new Date()});if(!verdict.eligible)throw Error('Provider ineligible: '+verdict.reasons.join(','));return provider;}
export function publicCapabilities(){return registry.list().map(p=>({id:p.id,name:p.name,assetClasses:[...p.assetClasses],streaming:p.streaming,history:p.history,technical:p.technical,approval:p.approval,activation:p.activation}));}
