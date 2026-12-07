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
export function mountGoldHistory({client,request,owner,isCurrent,host,win,doc}){
 const nonce=win.crypto.randomUUID(),frame=doc.createElement('iframe'),controller=new AbortController();let closed=false,busy=false;
 frame.title='Private Gold historical chart';frame.setAttribute('sandbox','allow-scripts');frame.referrerPolicy='no-referrer';frame.src='./gold-history.html?v=7-utc-views&theme='+(doc.body.dataset.theme==='dark'?'dark':'light')+'#'+nonce;
 const current=()=>!closed&&isCurrent()&&frame.isConnected;
 const receive=async event=>{
  if(!current()||event.source!==frame.contentWindow||event.origin!=='null'||event.data?.nonce!==nonce||event.data.type!=='psp-gold-history-request'||!Number.isSafeInteger(event.data.id)||event.data.id<1||busy)return;
  const id=event.data.id;busy=true;let result;
  try{result={ok:true,page:await requestGoldHistory({client,request,owner,isCurrent:current,query:event.data.query,signal:controller.signal})};}
  catch(e){result={ok:false,error:e.message};}
  finally{busy=false;}
  if(current())frame.contentWindow.postMessage({type:'psp-gold-history-result',nonce,id,...result},'*');
 };
 let ready=false;frame.addEventListener('load',()=>{ready=true;});
 const authorize=async()=>{if(!current()||win.navigator.onLine===false)return false;const {data,error}=await client.auth.getSession();if(error||data?.session?.user?.id!==owner||data.session.user.is_anonymous||!current())return false;let check=client.rpc('psp_private_chart_access_v1');if(typeof check?.abortSignal==='function')check=check.abortSignal(controller.signal);const result=await check;return !result.error&&result.data===true&&current()&&win.navigator.onLine!==false;};
 const panel=mountSavedHistoryPanel({doc,owner,authorize,isCurrent:current,signal:controller.signal,onOpen:({metadata,data})=>{if(!current()||!ready)throw Error('Historical workspace not ready. Retry.');frame.contentWindow.postMessage({type:'psp-saved-history-open',nonce,metadata:{instrument:metadata.instrument,provider:metadata.provider,rights:metadata.rights,resolution:metadata.resolution,priceBasis:metadata.priceBasis,timezone:metadata.timezone,count:metadata.count,earliest:metadata.earliest,latest:metadata.latest},data},'*',[data.buffer]);},onClear:()=>{if(current()&&ready)frame.contentWindow.postMessage({type:'psp-saved-history-clear',nonce},'*');}});
 const offline=()=>panel.lock();win.addEventListener('offline',offline);win.addEventListener('message',receive);host.replaceChildren(panel.element,frame);
 return ()=>{closed=true;controller.abort();panel.dispose();win.removeEventListener('offline',offline);win.removeEventListener('message',receive);frame.remove();};
}
