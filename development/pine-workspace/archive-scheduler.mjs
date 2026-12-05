// Private-host scheduler. One bounded batch per cycle; no production process starts automatically.
import {priority} from './history-archive.mjs';
export function createArchiveScheduler({archive,contexts,now=Date.now,intervalMs=30000,maxJobs=2,onStatus=()=>{},setTimer=setTimeout,clearTimer=clearTimeout}){
 if(!Array.isArray(contexts)||contexts.length>256||!Number.isSafeInteger(intervalMs)||intervalMs<1000||!Number.isSafeInteger(maxJobs)||maxJobs<1||maxJobs>2)throw Error('Invalid archive scheduler');
 let stopped=false,running=null,timer=null,abort=null;const rank=c=>{const n=priority.indexOf(c.providerSymbol);return n<0?999:n;};
 async function runOnce(){if(stopped)throw Error('Archive scheduler stopped');if(running)return running;abort=new AbortController();
  const work=(async()=>{const available=[];for(const c of contexts){if(abort.signal.aborted)break;try{const status=await archive.coverage(c),age=now()-(status.lastSync??0);
    if(status.retryAt>now()||['awaiting-permission','storage-constrained'].includes(status.state))continue;
    if(status.state==='provider-history-exhausted'&&age<Math.max(intervalMs,300000))continue;
    if(status.lastSync!=null&&age<intervalMs)continue;
    available.push({c,status});
   }catch(e){onStatus({state:'awaiting-permission',instrument:c.instrument,reason:String(e.message)});}}
   available.sort((a,b)=>rank(a.c)-rank(b.c)||(a.status.lastAttempt??0)-(b.status.lastAttempt??0));
   const selected=available.slice(0,maxJobs),results=await Promise.allSettled(selected.map(({c})=>archive.synchronize(c,{signal:abort.signal,force:true})));
   const summary={attempted:results.length,passed:results.filter(r=>r.status==='fulfilled').length,failed:results.filter(r=>r.status==='rejected').length};onStatus(summary);return summary;
  })();running=work;try{return await work;}finally{running=null;abort=null;}}
 function arm(){if(stopped||timer!==null)return;timer=setTimer(async()=>{timer=null;try{await runOnce();}catch(e){onStatus({state:'recovery-required',reason:String(e.message)});}finally{arm();}},intervalMs);}
 function start(){if(stopped)throw Error('Archive scheduler stopped');arm();return runOnce();}
 async function stop(){stopped=true;if(timer!==null)clearTimer(timer);timer=null;abort?.abort();await running?.catch(()=>{});}
 return Object.freeze({start,runOnce,stop});
}
