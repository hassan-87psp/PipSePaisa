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
 function control(args){return new Promise((resolve,reject)=>{
  let proc,done=false,timer;
  const finish=(error,value)=>{if(done)return;done=true;clearTimeout(timer);if(error)reject(error);else resolve(value);};
  try{
   proc=spawnProcess('docker',args,{stdio:['ignore','ignore','ignore']});
   timer=setTimeout(()=>{proc.kill('SIGKILL');finish(Error('Container control timeout'));},5000);
   proc.once('error',()=>finish(Error('Container control unavailable')));proc.once('close',code=>finish(null,code));
  }catch{finish(Error('Container control unavailable'));}
 });}
 async function cleanupContainer(name){if(await control(['rm','-f',name])!==0)throw Error('Runtime cleanup failed');}
 function failClosed(){closed=true;for(const pending of [...queue])finish(pending,Error('Runtime cleanup unavailable'));}
 function finish(job,error,value){
  if(job.done)return;job.done=true;job.signal?.removeEventListener('abort',job.cancel);
  jobs.delete(job);const n=(accounts.get(job.account)||1)-1;if(n)accounts.set(job.account,n);else accounts.delete(job.account);
  if(job.started)active--;else{const i=queue.indexOf(job);if(i>=0)queue.splice(i,1);}
  if(error)job.reject(error);else job.resolve(value);pump();
 }
 function pump(){while(!closed&&active<concurrency&&queue.length){const job=queue.shift();if(!job.done)start(job);}}
 async function start(job){
  job.started=true;active++;const name='psp-pine-job-'+randomUUID();let proc,timer,bytes=0,chunks=[],ending=false,created=false,stopping=null;
  const end=async(error,value)=>{
   if(ending)return;ending=true;clearTimeout(timer);
   if(created){
    try{await cleanupContainer(name);}catch{failClosed();error=Error('Runtime cleanup failed');}
   }
   if(error)proc?.kill('SIGKILL');
   finish(job,error,value);
  };
  job.stop=()=>{stopping=Error('Execution cancelled');if(created)void end(stopping);};
  timer=setTimeout(()=>{stopping=Error('Execution timeout');if(created)void end(stopping);},timeoutMs);
  try{
   // A named, non-running container is created first. No user code or payload is sent until start.
   const code=await control(['create','--name',name,'--label','psp.pine.isolated=true','--pull','never','-i','--network','none','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges','--memory','256m','--memory-swap','256m','--cpus','0.5','--pids-limit','64','--user','1000:1000',image]);
   if(code!==0){failClosed();await end(Error('Runtime creation failed'));return;}
   created=true;
   if(stopping){await end(stopping);return;}
   proc=spawnProcess('docker',['start','-a','-i',name],{stdio:['pipe','pipe','ignore']});
   proc.once('error',()=>void end(Error('Runtime unavailable')));
   proc.stdout.on('data',chunk=>{if(ending)return;bytes+=chunk.length;if(bytes>MAX_OUTPUT){void end(Error('Runtime output limit exceeded'));return;}chunks.push(chunk);});
   proc.stdin.on('error',()=>void end(Error('Runtime input failed')));
   proc.once('close',code=>{if(ending)return;if(code!==0){void end(Error('Pine execution rejected'));return;}try{const parsed=JSON.parse(Buffer.concat(chunks).toString('utf8'));void end(null,validatePineOutput(parsed,job.candles));}catch{void end(Error('Invalid runtime output'));}});
   proc.stdin.end(job.input);
  }catch{if(!created){failClosed();try{await cleanupContainer(name);}catch{}}await end(Error('Runtime unavailable'));}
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
