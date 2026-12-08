// Bounded private history navigation. Transport is supplied by the authenticated host.
import {createPagedHistoryStore} from './central-history-paged-store.mjs';
export function createBackwardHistoryController({fetchPage,fetchForward,onWindow=()=>{},onState=()=>{},pageSize=1000,maxPages=64,windowSize=12000}={}){
 if(typeof fetchPage!=='function'||(fetchForward!==undefined&&typeof fetchForward!=='function')||typeof onWindow!=='function'||typeof onState!=='function')throw Error('History transport required');
 const store=createPagedHistoryStore({pageSize,maxPages,windowSize});
 let identity=null,epoch=0,oldest=null,latest=null,liveEdge=null,ended=false,forwardEnded=false,active=null,disposed=false;
 function cancel(){active?.controller.abort();active=null;}
 function reset(key,before,{latestBefore=before}={}){if(disposed||!Number.isSafeInteger(before)||before<=0||!Number.isSafeInteger(latestBefore)||latestBefore<before)throw Error('Invalid history reset');cancel();epoch=store.reset(key);identity=key;oldest=before;latest=before;liveEdge=latestBefore;ended=false;forwardEnded=before===latestBefore;return epoch;}
 function current(key,g){return !disposed&&identity===key&&epoch===g;}
 function publish(start,end){if(!identity||disposed)return null;const window=store.window({key:identity,epoch,start,end});if(window)onWindow(window);return window;}
 async function older({prefetch=false}={}){
  if(disposed||!identity||ended)return null;
  if(active)return active.promise;
  const key=identity,g=epoch,before=oldest,controller=new AbortController();
  const job={controller,promise:null};active=job;
  job.promise=Promise.resolve().then(async()=>{
   try{
    if(!current(key,g)||controller.signal.aborted)return null;
    if(!prefetch)onState({state:'loading',before});
    const page=await fetchPage({key,before,limit:pageSize,signal:controller.signal});
    if(!current(key,g)||controller.signal.aborted)return null;
    if(page?.key!==key||page.before!==before||!Array.isArray(page.bars)||page.bars.length>pageSize||typeof page.exhausted!=='boolean')throw Error('Invalid history page identity');
    if(!page.bars.length){
     if(page.exhausted){ended=true;onState({state:'end',before});return null;}
     if(!Number.isSafeInteger(page.nextBefore)||page.nextBefore>=before||page.nextBefore<=0)throw Error('Unverified empty page');
     oldest=page.nextBefore;onState({state:'ready',before:oldest,prefetch});return {oldest,latest,loaded:0,ended:false};
    }
    const next=page.nextBefore;
    if(!Number.isSafeInteger(next)||next>=before||next>page.bars[0].time||next<=0)throw Error('Invalid older cursor');
    const ranges=store.pageRanges();
    if(!store.put({key,epoch:g,before,bars:page.bars,evict:'newest'}))return null;
    const retained=store.pageRanges();
    if(ranges.some(p=>!retained.some(r=>r.before===p.before))){latest=Math.max(...retained.map(r=>r.before));forwardEnded=false;}
    oldest=next;ended=page.exhausted;
    onState({state:ended?'end':'ready',before:oldest,prefetch});
    return {oldest,latest,loaded:page.bars.length,ended};
   }catch(e){if(current(key,g)&&!controller.signal.aborted)onState({state:'retry',before,direction:'backward'});return null;}
   finally{if(active===job)active=null;}
  });
  return job.promise;
 }
 async function newer(){
  if(disposed||!identity||forwardEnded||!fetchForward)return null;
  if(active)return active.promise;
  const key=identity,g=epoch,after=latest,controller=new AbortController(),job={controller,promise:null};active=job;
  job.promise=Promise.resolve().then(async()=>{
   try{
    if(!current(key,g)||controller.signal.aborted)return null;
    const page=await fetchForward({key,after,end:liveEdge,limit:pageSize,signal:controller.signal});
    if(!current(key,g)||controller.signal.aborted)return null;
    if(page?.key!==key||page.after!==after||!Array.isArray(page.bars)||page.bars.length>pageSize||typeof page.exhausted!=='boolean'||!Number.isSafeInteger(page.nextAfter)||page.nextAfter<=after||page.nextAfter>liveEdge||page.bars.some(b=>b.time<after||b.time>=page.nextAfter))throw Error('Invalid forward history page');
    if(page.bars.length){
     const ranges=store.pageRanges();if(!store.put({key,epoch:g,before:page.nextAfter,bars:page.bars,evict:'oldest'}))return null;
     const retained=store.pageRanges();
     if(ranges.some(p=>!retained.some(r=>r.before===p.before))){oldest=Math.min(...retained.map(r=>r.first));ended=false;}
    }
    latest=page.nextAfter;forwardEnded=page.exhausted||latest>=liveEdge;onState({state:'ready',before:oldest});
    return {oldest,latest,loaded:page.bars.length,ended,forwardEnded};
   }catch{if(current(key,g)&&!controller.signal.aborted)onState({state:'retry',before:oldest,direction:'forward'});return null;}
   finally{if(active===job)active=null;}
  });return job.promise;
 }
 function nearEdge({barsBefore,threshold=200}={}){if(!Number.isFinite(barsBefore)||!Number.isFinite(threshold)||threshold<0)throw Error('Invalid prefetch edge');return barsBefore<=threshold?older({prefetch:barsBefore>20}):Promise.resolve(null);}
 function dispose(){cancel();disposed=true;identity=null;store.dispose();}
 return Object.freeze({reset,older,newer,nearEdge,publish,dispose,pause:cancel,pageRanges:store.pageRanges,refresh({before,bars}){if(disposed||!identity)return false;return store.put({key:identity,epoch,before,bars,refresh:true});},stats:()=>({...store.stats(),oldest,latest,ended,forwardEnded,pending:!!active})});
}
