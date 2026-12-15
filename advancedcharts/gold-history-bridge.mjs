import {createOwnerArchiveBridge,validateArchiveQuery} from './owner-archive-bridge.mjs?v=4-catalogue';
import {mountSavedHistoryPanel} from './owner-saved-history-panel.mjs?v=2-details';
// Owner-side bridge: the historical chart iframe never receives credentials.
const API='https://pipsepaisa-api.vercel.app/api/private-chart';
const widths=Object.freeze({'1':60000,'5':300000,'15':900000,'30':1800000,'60':3600000,'240':14400000,D:86400000});
export function validateGoldHistoryQuery(q,now=Date.now()){
 if(!q||typeof q!=='object'||Array.isArray(q)||Object.keys(q).some(k=>!['symbol','resolution','before','limit'].includes(k))||q.symbol!=='XAUUSD'||!Object.hasOwn(widths,q.resolution))throw Error('Invalid Gold history query');
 const width=widths[q.resolution],before=q.before??Math.floor(now/width)*width,limit=q.limit??500;
 if(!Number.isSafeInteger(before)||before<=0||before>now||before%width!==0||!Number.isInteger(limit)||limit<1||limit>1000)throw Error('Invalid Gold history page');
 return {symbol:'XAUUSD',resolution:q.resolution,before,limit};
}
export async function requestGoldHistory({client,request=fetch,owner,isCurrent,query,signal}){
 const checked=validateGoldHistoryQuery(query);if(!isCurrent())throw Error('Session closed');
 const {data,error}=await client.auth.getSession(),session=data?.session;
 if(error||session?.user?.id!==owner||session?.user?.is_anonymous||!session?.access_token||!isCurrent())throw Error('Access denied');
 const r=await request(API,{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({mode:'gold-history',query:checked}),cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(30000)])});
 if(!isCurrent())throw Error('Session closed');
 if(!r.ok)throw Error(r.status===503?'Deep history not yet available':r.status===401||r.status===403?'Access denied':'Historical request failed');
 const page=await r.json();if(!isCurrent())throw Error('Session closed');
 if(page?.symbol!=='XAUUSD'||page.provider!=='histdata'||page.priceBasis!=='bid'||page.resolution!==checked.resolution||page.live!==false||page.mode!=='historical-only'||!Array.isArray(page.bars)||page.bars.length>checked.limit)throw Error('Invalid historical response');
 return page;
}
// Historical-only read view of one exact archive source. No live merging or
// production schema changes. Underlying price basis and upstream remain unknown.
const archiveBases=Object.freeze({'1':'1','2':'1','3':'1','5':'5','10':'5','15':'15','20':'5','30':'30','45':'15','60':'60','120':'60','180':'60','240':'240','360':'60','480':'240','720':'240','D':'D','W':'D','M':'D'});
const archiveIntervals=Object.freeze({'1':'1m','5':'5m','15':'15m','30':'30m','60':'1h','240':'4h','D':'1d'});
const validArchiveSymbol=symbol=>typeof symbol==='string'&&/^[A-Z0-9._-]{1,32}$/.test(symbol);
export function routeArchiveView(q){
 if(!q||typeof q!=='object'||Array.isArray(q)||Object.keys(q).length!==2||!validArchiveSymbol(q.symbol)||!Object.hasOwn(archiveBases,q.resolution))throw Error('Invalid historical archive view');
 const base=archiveBases[q.resolution];return {symbol:q.symbol,resolution:q.resolution,base,interval:archiveIntervals[base]};
}
export async function requestArchiveView({client,request=fetch,owner,authorize,isCurrent,query,signal,clock=Date.now,maxPages=12}){
 const q=routeArchiveView(query),current=()=>isCurrent()&&!signal.aborted;
 if(!Number.isInteger(maxPages)||maxPages<1||maxPages>100||!current()||!await authorize())throw Error('Access denied');
 const response=await request('https://biquote.io/api/'+q.symbol+'/ohlc?'+new URLSearchParams({interval:q.interval,limit:'1000'}),{cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(15000)])});
 if(!response.ok||!current())throw Error('Provider history unavailable');
 const body=await response.json();
 if(body?.symbol!==q.symbol||body.interval!==q.interval||!Array.isArray(body.bars)||body.bars.length>1001)throw Error('Invalid provider window');
 const candidates=[],seen=new Map();for(const b of body.bars){
  if(b?.isOpen!==false||b.partial===true)continue;
  const t=Date.parse(b.openTime),source=b.source??'not-reported';if(t+widths[q.base]>clock())continue;
  const a=validateArchiveQuery({symbol:q.symbol,interval:q.interval,before:t,limit:1000,open:b.open,high:b.high,low:b.low,close:b.close,source},clock());
  if(seen.has(t)&&JSON.stringify(seen.get(t))!==JSON.stringify(a))throw Error('Conflicting provider history');
  if(!seen.has(t)){seen.set(t,a);candidates.push(a);}
 }
 candidates.sort((a,b)=>b.before-a.before);if(!candidates.length)throw Error('No closed provider anchor');
 const archive=createOwnerArchiveBridge({client,clock,ttl:0});let id=0,anchor=null,page=null,pages=0,rows=[];
 const read=async a=>{if(!current())throw Error('Cancelled');let reply;await archive.load({owner,requestId:++id,query:a,isCurrent:current,reply:v=>{reply=v;}});if(!reply?.ok)throw Error('Protected archive unavailable');return reply.value;};
 const abort=()=>archive.reset();signal.addEventListener('abort',abort,{once:true});
 try{
  for(const offset of [...new Set([0,1,5,20,50].map(i=>Math.min(i,candidates.length-1)))]){
   const a=candidates[offset],result=await read(a);if(result.compatible){anchor=a;page=result;break;}
  }
  if(!anchor)throw Error('No exact compatible archived boundary; cannot merge or infer source');
  // RPC establishes the anchor is an exact stored candle. Only archive rows and
  // this verified archived anchor are displayed, not the unmatched live window.
  rows=[{openTime:new Date(anchor.before).toISOString(),open:anchor.open,high:anchor.high,low:anchor.low,close:anchor.close,source:anchor.source}];
  for(;;){pages++;rows=page.bars.concat(rows);if(page.bars.length<1000||pages>=maxPages)break;const b=page.bars[0];page=await read(validateArchiveQuery({symbol:q.symbol,interval:q.interval,before:Date.parse(b.openTime),limit:1000,open:b.open,high:b.high,low:b.low,close:b.close,source:anchor.source},clock()));if(!page.compatible)throw Error('Archive boundary changed');}
  if(!current()||!await authorize())throw Error('Access denied');
  const data=new Float64Array(rows.length*5);for(let i=0;i<rows.length;i++){const b=rows[i];data.set([Date.parse(b.openTime)/1000,b.open,b.high,b.low,b.close],i*5);}
  return {metadata:{...q,provider:'biquote',upstream:anchor.source,priceBasis:'provider-ohlc',timezone:'UTC',count:rows.length,pageLimitReached:pages>=maxPages&&page.bars.length===1000},data};
 }finally{signal.removeEventListener('abort',abort);archive.reset();}
}
export function mountGoldHistory({client,request,owner,isCurrent,host,win,doc,initialArchive=null,centralEnabled=false}){
 const nonce=win.crypto.randomUUID(),frame=doc.createElement('iframe'),controller=new AbortController();let closed=false,busy=false,archiveRequest=null,lastArchiveId=0,centralRequest=null,lastCentralId=0;
 frame.title='Private Gold historical chart';frame.setAttribute('sandbox','allow-scripts');frame.referrerPolicy='no-referrer';frame.src='./gold-history.html?v=21-auto-gold&theme='+(doc.body.dataset.theme==='dark'?'dark':'light')+'#'+nonce;
 const current=()=>!closed&&isCurrent()&&frame.isConnected;
 const receive=async event=>{
  if(current()&&event.source===frame.contentWindow&&event.origin==='null'&&event.data?.nonce===nonce&&event.data.type==='psp-central-history-request'){
   if(centralEnabled!==true)return;
   const {id,query}=event.data;if(!Number.isSafeInteger(id)||id<=lastCentralId)return;
   lastCentralId=id;centralRequest?.abort();const active=new AbortController();centralRequest=active;
   const alive=()=>current()&&centralRequest===active&&!active.signal.aborted&&win.navigator.onLine!==false;
   try{const page=await requestAutomaticGoldHistory({client,request,owner,isCurrent:alive,query,signal:AbortSignal.any([controller.signal,active.signal])});if(alive())frame.contentWindow.postMessage({type:'psp-central-history-result',nonce,id,ok:true,page},'*');}
   catch(e){if(alive())frame.contentWindow.postMessage({type:'psp-central-history-result',nonce,id,ok:false,error:String(e.message).slice(0,120)},'*');}
   finally{if(centralRequest===active)centralRequest=null;}return;
  }
  if(current()&&event.source===frame.contentWindow&&event.origin==='null'&&event.data?.nonce===nonce&&event.data.type==='psp-central-history-cancel'){
   if(event.data.id===lastCentralId)centralRequest?.abort();return;
  }
  if(current()&&event.source===frame.contentWindow&&event.origin==='null'&&event.data?.nonce===nonce&&event.data.type==='psp-archive-view-request'){
   const {id,query}=event.data;if(!Number.isSafeInteger(id)||id<=lastArchiveId)return;lastArchiveId=id;archiveRequest?.abort();const active=new AbortController();archiveRequest=active;const alive=()=>current()&&archiveRequest===active&&win.navigator.onLine!==false&&!active.signal.aborted;
   try{const {metadata,data}=await requestArchiveView({client,request,owner,authorize,isCurrent:alive,query,signal:AbortSignal.any([controller.signal,active.signal])});if(alive())frame.contentWindow.postMessage({type:'psp-archive-view-result',nonce,id,ok:true,metadata,data},'*',[data.buffer]);}catch(e){if(alive())frame.contentWindow.postMessage({type:'psp-archive-view-result',nonce,id,ok:false,error:String(e.message).slice(0,140)},'*');}finally{if(archiveRequest===active)archiveRequest=null;}return;
  }
  if(!current()||event.source!==frame.contentWindow||event.origin!=='null'||event.data?.nonce!==nonce||event.data.type!=='psp-gold-history-request'||!Number.isSafeInteger(event.data.id)||event.data.id<1||busy)return;
  const id=event.data.id;busy=true;let result;
  try{result={ok:true,page:await requestGoldHistory({client,request,owner,isCurrent:current,query:event.data.query,signal:controller.signal})};}
  catch(e){result={ok:false,error:e.message};}
  finally{busy=false;}
  if(current())frame.contentWindow.postMessage({type:'psp-gold-history-result',nonce,id,...result},'*');
 };
 let ready=false;frame.addEventListener('load',()=>{ready=true;if(centralEnabled===true&&current()){const initial=initialArchive?{symbol:initialArchive.symbol,target:centralTargetForResolution[initialArchive.resolution],...(Number.isSafeInteger(initialArchive.before)?{before:initialArchive.before}:{})}:null;frame.contentWindow.postMessage({type:'psp-central-history-enable',nonce,initial},'*');}else if(initialArchive&&current())frame.contentWindow.postMessage({type:'psp-archive-view-start',nonce,query:routeArchiveView(initialArchive)},'*');});
 const authorize=async()=>{if(!current()||win.navigator.onLine===false)return false;const {data,error}=await client.auth.getSession();if(error||data?.session?.user?.id!==owner||data.session.user.is_anonymous||!current())return false;let check=client.rpc('psp_private_chart_access_v1');if(typeof check?.abortSignal==='function')check=check.abortSignal(controller.signal);const result=await check;return !result.error&&result.data===true&&current()&&win.navigator.onLine!==false;};
 const panel=mountSavedHistoryPanel({doc,owner,authorize,isCurrent:current,signal:controller.signal,onOpen:({metadata,data})=>{if(!current()||!ready)throw Error('Historical workspace not ready. Retry.');frame.contentWindow.postMessage({type:'psp-saved-history-open',nonce,metadata:{instrument:metadata.instrument,provider:metadata.provider,rights:metadata.rights,resolution:metadata.resolution,priceBasis:metadata.priceBasis,timezone:metadata.timezone,count:metadata.count,earliest:metadata.earliest,latest:metadata.latest},data},'*',[data.buffer]);},onClear:()=>{if(current()&&ready)frame.contentWindow.postMessage({type:'psp-saved-history-clear',nonce},'*');}});
 const offline=()=>{archiveRequest?.abort();centralRequest?.abort();panel.lock();if(current()){frame.contentWindow.postMessage({type:'psp-archive-view-clear',nonce},'*');frame.contentWindow.postMessage({type:'psp-central-history-offline',nonce},'*');}};win.addEventListener('offline',offline);win.addEventListener('message',receive);host.replaceChildren(panel.element,frame);
 return ()=>{closed=true;archiveRequest?.abort();centralRequest?.abort();controller.abort();panel.dispose();win.removeEventListener('offline',offline);win.removeEventListener('message',receive);frame.remove();};
}

// The parent alone holds the authenticated session. No token enters the sandbox.
export const centralTargets=Object.freeze(['M1','M2','M3','M5','M10','M15','M20','M30','M45','H1','H2','H3','H4','H6','H8','H12','D1','W1','MN1']);
export async function requestCentralHistory({client,request=fetch,owner,isCurrent,query:q,signal,clock=Date.now}={}){
 if(!q||typeof q!=='object'||Array.isArray(q)||Object.keys(q).some(k=>!['symbol','target','start','end','limit','direction','cursor','source'].includes(k))||(Object.hasOwn(q,'source')&&(q.symbol!=='XAUUSD'||!['biquote','owner-upload'].includes(q.source)))||typeof q.symbol!=='string'||!/^[A-Z0-9._-]{1,32}$/.test(q.symbol)||!centralTargets.includes(q.target)||!Number.isSafeInteger(q.start)||!Number.isSafeInteger(q.end)||q.start<946684800000||q.end<=q.start||q.end>clock()||!Number.isInteger(q.limit)||q.limit<1||q.limit>1000||!['backward','forward'].includes(q.direction)||!isCurrent()||signal?.aborted)throw Error('Invalid central historical request');
 const {data,error}=await client.auth.getSession(),session=data?.session;
 if(error||session?.user?.id!==owner||session.user.is_anonymous||!session.access_token||!isCurrent()||signal?.aborted)throw Error('Access denied');
 const response=await request(API,{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({mode:'central-history',query:q}),cache:'no-store',credentials:'omit',redirect:'error',signal:AbortSignal.any([signal,AbortSignal.timeout(30000)])});
 if(!isCurrent()||signal.aborted)throw Error('Request cancelled');
 if(!response.ok)throw Error(response.status===401||response.status===403?'Access denied':response.status===503?'Central history unavailable':'Historical request failed');
 const p=await response.json();
 if(!isCurrent()||signal.aborted||p?.symbol!==q.symbol||p.target!==q.target||p.continuityGuaranteed!==false||!Array.isArray(p.bars)||p.bars.length>q.limit)throw Error('Invalid central history response');
 for(const [direction,cursor] of [['backward',p.previousCursor],['forward',p.nextCursor]])if(cursor!==null&&(!cursor||cursor.symbol!==q.symbol||cursor.target!==q.target||cursor.seriesId!==p.seriesId||cursor.direction!==direction||cursor.rangeStart!==q.start||cursor.rangeEnd!==q.end||!Number.isSafeInteger(cursor.time)||cursor.time<=q.start||cursor.time>=q.end))throw Error('Invalid central cursor');
 let last=0;
 for(const b of p.bars){
  if(b.instrument!==q.symbol||b.resolution!==q.target||b.provider!==p.provider||b.upstreamSource!==p.upstreamSource||b.priceBasis!==p.priceBasis||b.calendarId!==p.calendarId||b.sourceTimezone!=='UTC'||typeof b.sourceSymbol!=='string'||!b.sourceSymbol||b.sourceSymbol!==p.bars[0].sourceSymbol||b.volumeType!==p.bars[0].volumeType||b.closed!==true||(b.completion!=='closed'&&!(p.origin==='aggregated'&&p.sessionCompletenessVerified===false&&b.completion==='observed'))||!Number.isSafeInteger(b.openTime)||!Number.isSafeInteger(b.endTime)||b.openTime<=last||b.openTime<q.start||b.endTime>q.end||b.endTime<=b.openTime||![b.open,b.high,b.low,b.close].every(x=>typeof x==='number'&&Number.isFinite(x)&&x>0)||b.high<Math.max(b.open,b.low,b.close)||b.low>Math.min(b.open,b.high,b.close))throw Error('Invalid central candle');
  last=b.openTime;
 }
 if(p.bars.length&&(!Number.isSafeInteger(p.seriesId)||p.seriesId<1||!['native','aggregated'].includes(p.origin)||!centralTargets.includes(p.sourceResolution)))throw Error('Invalid source identity');
 return p;
}

// The main live chart may consume central native history only when the exact
// closed provider anchor agrees. An approved but different source stays in the
// separate historical view; no cross-provider or derived-to-native splice.
export const centralTargetForResolution=Object.freeze({'1':'M1','2':'M2','3':'M3','5':'M5','10':'M10','15':'M15','20':'M20','30':'M30','45':'M45','60':'H1','120':'H2','180':'H3','240':'H4','360':'H6','480':'H8','720':'H12','D':'D1','W':'W1','M':'MN1'});
const nativeCentralIntervals=Object.freeze({'1m':['M1',60000],'5m':['M5',300000],'15m':['M15',900000],'30m':['M30',1800000],'1h':['H1',3600000],'4h':['H4',14400000],'1d':['D1',86400000]});
export async function requestCentralNativeOlder({client,request,owner,isCurrent,query,signal,clock=Date.now}){
 const q=validateArchiveQuery(query,clock()),[target,width]=nativeCentralIntervals[q.interval];
 const end=q.before+width;
 if(end>clock())return null;
 const page=await requestCentralHistory({client,request,owner,isCurrent,signal,clock,query:{symbol:q.symbol,target,start:946684800000,end,limit:Math.min(1000,q.limit+1),direction:'backward',...(q.symbol==='XAUUSD'?{source:'biquote'}:{})}});
 if(page.provider!=='biquote'||page.upstreamSource!==q.source||page.priceBasis!=='provider-ohlc'||page.origin!=='native'||page.sourceResolution!==target)return null;
 const anchor=page.bars.at(-1);
 if(!anchor||anchor.openTime!==q.before||anchor.endTime!==end||!['open','high','low','close'].every(k=>anchor[k]===q[k]))return null;
 const bars=page.bars.slice(0,-1).map(b=>({openTime:new Date(b.openTime).toISOString(),open:b.open,high:b.high,low:b.low,close:b.close,tickVolume:b.volume,source:b.upstreamSource,isOpen:false}));
 // If the selected central source has no older rows, allow the existing
 // exact-anchor legacy reader to check its independently protected archive.
 if(!bars.length)return null;
 return {compatible:true,bars,provider:'biquote',symbol:q.symbol,interval:q.interval,continuityGuaranteed:false};
}

/** A small, historical-only first paint for the native chart. Never invent a live bar. */
export async function requestCentralNativeSeed({client,request,owner,isCurrent,query,signal,clock=Date.now}){
 if(!query||typeof query!=='object'||Object.keys(query).length!==2||!validArchiveSymbol(query.symbol)||!['1','5','15','30','60','240','D'].includes(query.resolution))return null;
 const target=centralTargetForResolution[query.resolution],end=Math.floor(clock()/1000)*1000;
 const p=await requestCentralHistory({client,request,owner,isCurrent,signal,clock,query:{symbol:query.symbol,target,start:946684800000,end,limit:200,direction:'backward',...(query.symbol==='XAUUSD'?{source:'biquote'}:{})}});
 if(p.provider!=='biquote'||p.rightsState!=='direct-product'||p.priceBasis!=='provider-ohlc'||p.origin!=='native'||p.sourceResolution!==target||!p.bars.length)return null;
 return p.bars.map(b=>({symbol:query.symbol,resolution:query.resolution,provider:'biquote',instrument:'BIQUOTE:'+query.symbol,providerSymbol:query.symbol,openTime:b.openTime,closeTime:b.endTime-1,open:b.open,high:b.high,low:b.low,close:b.close,volume:b.volume,tickVolume:b.volume,actualVolume:null,volumeType:b.volumeType,priceBasis:b.priceBasis,source:b.upstreamSource,sourceProvenance:'private-biquote-archive',isOpen:false,completion:'closed',partial:false,providerClosed:true,qualityFlags:[]}));
}

const goldDeepTargets=new Set(['H1','H2','H3','H4','H6','H8','H12','D1','W1','MN1']);
// A composite display page, never a permanent series. Each input page is
// independently owner-checked and validated; no OHLC values are synthesized.
// When both sources contain the same target bucket, prefer Biquote's entire bar.
export async function requestAutomaticGoldHistory(args){
 const q=args.query;
 if(q?.symbol!=='XAUUSD'||!goldDeepTargets.has(q.target)||Object.hasOwn(q,'source')||q.cursor!=null)return requestCentralHistory(args);
 const providers=['owner-upload','biquote'];
 const pages=await Promise.all(providers.map(source=>requestCentralHistory({...args,query:{...q,source}})));
 if(!args.isCurrent()||args.signal?.aborted)throw Error('Request cancelled');
 for(let i=0;i<pages.length;i++)if(pages[i].bars.length&&pages[i].provider!==providers[i])throw Error('Gold source mismatch');
 const backward=q.direction==='backward',cursorKey=backward?'previousCursor':'nextCursor';
 // If a source has more rows, its cursor defines the common scanned boundary.
 // Do not return rows past that boundary until BOTH sources can be compared.
 const edges=pages.map(p=>p[cursorKey]?.time).filter(Number.isSafeInteger);
 const edge=edges.length?(backward?Math.max(...edges):Math.min(...edges)):(backward?q.start:q.end);
 const byTime=new Map();
 for(const p of pages)for(const bar of p.bars)if(backward?bar.openTime>=edge:bar.endTime<=edge)byTime.set(bar.openTime,bar);
 const ordered=[...byTime.values()].sort((a,b)=>a.openTime-b.openTime);
 const bars=backward?ordered.slice(-q.limit):ordered.slice(0,q.limit);
 const more=edges.length>0||ordered.length>q.limit;
 const boundary=ordered.length>q.limit?(backward?bars[0].openTime:bars.at(-1).endTime):edge;
 const cursor=more&&boundary>q.start&&boundary<q.end?{time:boundary}:null;
 return {symbol:q.symbol,target:q.target,seriesId:null,provider:'gold-composite',origin:'source-preserving-display',bars,continuityGuaranteed:false,sessionCompletenessVerified:false,state:bars.length?'partial-coverage':'no-observations-in-window',previousCursor:backward?cursor:null,nextCursor:backward?null:cursor};
}
