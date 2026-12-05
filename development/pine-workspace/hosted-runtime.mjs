// Authenticated parent only. Never pass credentials into the chart iframe or a runner.
import {validatePineOutput} from './pine-output.mjs';
export function createHostedPineRuntime({client,endpoint,owner,fetchImpl=fetch}){
 const base=new URL(endpoint);
 if(base.protocol!=='https:'&&!(base.protocol==='http:'&&['localhost','127.0.0.1'].includes(base.hostname)))throw Error('HTTPS Pine runtime required');
 let closed=false;const pending=new Map();
 async function token(){if(closed)throw Error('Runtime closed');const {data,error}=await client.auth.getSession();if(error||!data.session||data.session.user.id!==owner||data.session.user.is_anonymous)throw Error('Account changed');return data.session.access_token;}
 async function run(request){
  const auth=await token();if(closed)throw Error('Runtime closed');
  const id=crypto.randomUUID(),url=new URL('/v1/jobs/'+id,base),controller=new AbortController();pending.set(id,controller);
  const timer=setTimeout(()=>controller.abort(),30000);
  try{
   const response=await fetchImpl(url,{method:'POST',headers:{Authorization:'Bearer '+auth,'Content-Type':'application/json'},body:JSON.stringify(request),signal:controller.signal,credentials:'omit',cache:'no-store',redirect:'error'});
   const body=await response.json();if(!response.ok)throw Error(body.error||'Execution failed');
   await token();if(controller.signal.aborted)throw Error('Execution cancelled');
   return validatePineOutput(body.plots,request.candles);
  }finally{clearTimeout(timer);pending.delete(id);}
 }
 function cancelAll(){for(const controller of pending.values())controller.abort();}
 const sub=client.auth.onAuthStateChange?.((_event,session)=>{if(!session?.user||session.user.id!==owner){closed=true;cancelAll();}})?.data?.subscription;
 function dispose(){closed=true;cancelAll();sub?.unsubscribe();}
 return {run,cancelAll,dispose};
}
