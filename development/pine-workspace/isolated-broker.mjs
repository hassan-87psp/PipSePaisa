// Trusted server-side broker. Never expose Docker socket to browsers or runner containers.
// Account identity must be supplied by a verified server-side authentication adapter.
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {validatePineOutput} from './pine-output.mjs';
import {validateSnapshotBars} from './snapshot-provider.mjs';
const MAX_INPUT=2*1024*1024,MAX_OUTPUT=8*1024*1024;
export function createIsolatedBroker({image,concurrency=2,maxQueue=8,perAccount=2,timeoutMs=12000,spawnProcess=spawn}={}){
 if(typeof image!=='string'||!/^psp-pine-[a-z0-9-]+(?::[a-zA-Z0-9._-]+)?$/.test(image))throw Error('Approved local runtime image required');
 if(![concurrency,maxQueue,perAccount,timeoutMs].every(Number.isInteger)||concurrency<1||concurrency>4||maxQueue<1||maxQueue>32||perAccount<1||perAccount>4||timeoutMs<100||timeoutMs>30000)throw Error('Invalid broker limits');
 let closed=false,active=0;const queue=[],accounts=new Map(),jobs=new Set();
 function cleanupContainer(name){return new Promise((resolve,reject)=>{
  const p=spawnProcess('docker',['rm','-f',name],{stdio:'ignore'});
  p.once('error',reject);p.once('close',code=>code===0||code===1?resolve():reject(Error('Runtime cleanup failed')));
 });}
 function finish(job,error,value){
  if(job.done)return;job.done=true;job.signal?.removeEventListener('abort',job.cancel);
  jobs.delete(job);const n=(accounts.get(job.account)||1)-1;if(n)accounts.set(job.account,n);else accounts.delete(job.account);
  if(job.started)active--;else{const i=queue.indexOf(job);if(i>=0)queue.splice(i,1);}
  if(error)job.reject(error);else job.resolve(value);pump();
 }
 function pump(){while(!closed&&active<concurrency&&queue.length){const job=queue.shift();if(!job.done)start(job);}}
 function start(job){
  job.started=true;active++;const name='psp-pine-job-'+randomUUID();let proc,timer,bytes=0,chunks=[],ending=false;
  const end=async(error,value)=>{
   if(ending)return;ending=true;clearTimeout(timer);
   if(error){
    proc?.kill('SIGKILL');
    try{await cleanupContainer(name);}catch{closed=true;for(const pending of [...queue])finish(pending,Error('Runtime cleanup unavailable'));}
   }
   finish(job,error,value);
  };
  job.stop=()=>void end(Error('Execution cancelled'));
  try{
   proc=spawnProcess('docker',['run','--rm','--name',name,'--pull','never','-i','--network','none','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges','--memory','256m','--memory-swap','256m','--cpus','0.5','--pids-limit','64','--user','1000:1000',image],{stdio:['pipe','pipe','ignore']});
   timer=setTimeout(()=>void end(Error('Execution timeout')),timeoutMs);
   proc.once('error',()=>void end(Error('Runtime unavailable')));
   proc.stdout.on('data',chunk=>{if(ending)return;bytes+=chunk.length;if(bytes>MAX_OUTPUT){void end(Error('Runtime output limit exceeded'));return;}chunks.push(chunk);});
   proc.stdin.on('error',()=>void end(Error('Runtime input failed')));
   proc.once('close',code=>{if(ending)return;if(code!==0){void end(Error('Pine execution rejected'));return;}try{const parsed=JSON.parse(Buffer.concat(chunks).toString('utf8'));void end(null,validatePineOutput(parsed,job.candles));}catch{void end(Error('Invalid runtime output'));}});
   proc.stdin.end(job.input);
  }catch{void end(Error('Runtime unavailable'));}
 }
 function run(account,request,{signal}={}){
  if(closed)return Promise.reject(Error('Runtime unavailable'));
  if(typeof account!=='string'||!/^[a-zA-Z0-9_-]{1,128}$/.test(account))return Promise.reject(Error('Authenticated account required'));
  if(signal?.aborted)return Promise.reject(Error('Execution cancelled'));
  if((accounts.get(account)||0)>=perAccount||active>=concurrency&&queue.length>=maxQueue)return Promise.reject(Error('Execution quota reached'));
  let input,candles;
  try{
   const {source,inputOverrides,snapshot}=request;
   if(typeof source!=='string'||Buffer.byteLength(source)>262144)throw Error('Invalid Pine source');
   candles=validateSnapshotBars(request.candles);
   input=JSON.stringify({source,candles,inputOverrides,snapshot});
   if(Buffer.byteLength(input)>MAX_INPUT)throw Error('Runtime input limit exceeded');
  }catch(e){return Promise.reject(e);}
  return new Promise((resolve,reject)=>{
   const job={account,input,candles,resolve,reject,signal,started:false,done:false};
   job.cancel=()=>job.started?job.stop?.():finish(job,Error('Execution cancelled'));
   accounts.set(account,(accounts.get(account)||0)+1);jobs.add(job);signal?.addEventListener('abort',job.cancel,{once:true});queue.push(job);pump();
  });
 }
 function dispose(){closed=true;for(const job of [...jobs])job.cancel();}
 return {run,dispose,stats:()=>({active,queued:queue.length,accounts:accounts.size,closed})};
}
