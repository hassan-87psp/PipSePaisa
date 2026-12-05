// Trusted API boundary. No token, account identifier or credential reaches a runner.
import {createServer} from 'node:http';
import {createReadStream,statSync} from 'node:fs';
import {validateSnapshotBars,createSnapshotProvider} from './snapshot-provider.mjs';
import {validateInputOverrides} from './input-overrides.mjs';
const MAX_BODY=2*1024*1024,UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function createSupabaseVerifier({url,publicKey,issuer=url.replace(/\/$/,'')+'/auth/v1',fetchImpl=fetch}){
 const base=new URL(url);
 if(base.protocol!=='https:'&&!(base.protocol==='http:'&&['127.0.0.1','localhost'].includes(base.hostname)))throw Error('HTTPS Auth endpoint required');
 if(!publicKey||publicKey.length>4096)throw Error('Public Auth key required');
 return async header=>{
  if(typeof header!=='string'||header.length>8192||!/^Bearer [A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(header))throw Error('Unauthorized');
  const token=header.slice(7);let claims;
  try{claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString('utf8'));}catch{throw Error('Unauthorized');}
  // Unverified claims only reject early; authorization requires remote Auth verification.
  if(claims.iss!==issuer||claims.aud!=='authenticated'||claims.role!=='authenticated'||!UUID.test(claims.sub)||!Number.isFinite(claims.exp)||claims.exp<=Date.now()/1000||claims.is_anonymous===true)throw Error('Unauthorized');
  const response=await fetchImpl(new URL('/auth/v1/user',base),{headers:{apikey:publicKey,Authorization:header},redirect:'error',signal:AbortSignal.timeout(4000)});
  if(!response.ok)throw Error('Unauthorized');
  const user=await response.json();
  if(user.id!==claims.sub||user.is_anonymous===true||claims.exp<=Date.now()/1000)throw Error('Unauthorized');
  return {account:user.id,expiresAt:claims.exp*1000};
 };
}
function parseRequest(body){
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(k=>!['source','candles','inputOverrides','snapshot'].includes(k)))throw Error('Invalid request');
 if(typeof body.source!=='string'||Buffer.byteLength(body.source)>262144||!/^\s*\/\/@version\s*=\s*[56]\s*\r?\n/.test(body.source))throw Error('Invalid source');
 const candles=validateSnapshotBars(body.candles),inputOverrides=validateInputOverrides(body.inputOverrides);
 if(body.snapshot!==undefined)createSnapshotProvider({...body.snapshot,candles});
 return {source:body.source,candles,inputOverrides,...(body.snapshot?{snapshot:body.snapshot}:{})};
}
async function readBody(req){
 if(!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type']||''))throw Error('Invalid content type');
 const length=Number(req.headers['content-length']||0);if(!Number.isFinite(length)||length>MAX_BODY)throw Error('Body too large');
 let bytes=0;const chunks=[];
 for await(const chunk of req){bytes+=chunk.length;if(bytes>MAX_BODY)throw Error('Body too large');chunks.push(chunk);}
 return parseRequest(JSON.parse(Buffer.concat(chunks).toString('utf8')));
}
export function createRuntimeService({broker,verify,origin,enabled=false,ratePerMinute=30,now=Date.now,sourceArchive=null}){
 if(!/^https:\/\/[^/]+$/.test(origin)||!Number.isInteger(ratePerMinute)||ratePerMinute<1||ratePerMinute>120)throw Error('Invalid service configuration');
 const jobs=new Map(),rates=new Map();let incoming=0,closed=false;
 function rate(account){
  const time=now();for(const [id,b] of rates)if(time-b.start>=60000)rates.delete(id);
  let b=rates.get(account);if(!b){if(rates.size>=1000)return false;b={start:time,count:0};rates.set(account,b);}
  return ++b.count<=ratePerMinute;
 }
 const server=createServer({requestTimeout:10000,headersTimeout:5000,maxHeaderSize:16384},async(req,res)=>{
  const send=(status,data)=>{if(res.destroyed||res.writableEnded)return;res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));};
  const fail=(status,error)=>send(status,{error});
  const requestOrigin=req.headers.origin;
  res.setHeader('Vary','Origin');
  if(requestOrigin&&requestOrigin!==origin){fail(403,'Origin not allowed');return;}
  if(requestOrigin===origin){res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Access-Control-Allow-Methods','POST, DELETE, OPTIONS');res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type');}
  if(req.method==='GET'&&req.url==='/source'){
   if(!enabled||!sourceArchive){fail(404,'Not found');return;}
   try{const info=statSync(sourceArchive);if(!info.isFile())throw Error('Unavailable');res.writeHead(200,{'Content-Type':'application/gzip','Content-Disposition':'attachment; filename="psp-pine-runtime-source.tar.gz"','Content-Length':info.size,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});const stream=createReadStream(sourceArchive);stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy());stream.pipe(res);}catch{fail(503,'Source unavailable');}return;
  }
  if(req.method==='GET'&&req.url==='/health'){const ready=enabled&&!closed&&!broker.stats().closed;send(ready?200:503,{ready});return;}
  const route=/^\/v1\/jobs\/([0-9a-f-]{36})$/i.exec(req.url||'');
  if(!route||!UUID.test(route[1])){fail(404,'Not found');return;}
  if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}
  if(!enabled||closed||broker.stats().closed){fail(503,'Runtime disabled or unavailable');return;}
  if(!['POST','DELETE'].includes(req.method)){fail(405,'Method not allowed');return;}
  if(incoming>=24){fail(429,'Request capacity reached');return;}incoming++;
  try{
   let identity;try{identity=await verify(req.headers.authorization);}catch{fail(401,'Unauthorized');return;}
   const {account,expiresAt}=identity,id=route[1];
   if(req.method==='DELETE'){const job=jobs.get(id);if(!job||job.account!==account){fail(404,'Not found');return;}job.controller.abort();send(202,{cancelled:true});return;}
   if(!rate(account)){fail(429,'Account rate limit reached');return;}
   if(jobs.size>=10){fail(429,'Execution capacity reached');return;}
   if(jobs.has(id)){fail(409,'Job unavailable');return;}
   let request;try{request=await readBody(req);}catch{fail(400,'Invalid execution request');return;}
   if(closed||res.destroyed||expiresAt<=now()){fail(401,'Session unavailable');return;}
   if(jobs.has(id)||jobs.size>=10){fail(429,'Execution capacity reached');return;}
   const controller=new AbortController(),job={account,controller};jobs.set(id,job);
   const abort=()=>controller.abort();res.once('close',abort);
   const expiry=setTimeout(abort,Math.max(1,Math.min(expiresAt-now(),2147483647)));
   try{const plots=await broker.run(account,request,{signal:controller.signal});if(controller.signal.aborted)fail(409,'Execution cancelled');else send(200,{plots});}
   catch(e){if(controller.signal.aborted)fail(409,'Execution cancelled');else if(/quota/.test(e.message))fail(429,'Execution quota reached');else if(/timeout/.test(e.message))fail(504,'Execution timeout');else fail(422,'Pine execution failed or unsupported');}
   finally{clearTimeout(expiry);res.removeListener('close',abort);if(jobs.get(id)===job)jobs.delete(id);}
  }finally{incoming--;}
 });
 server.maxConnections=64;server.keepAliveTimeout=3000;
 function dispose(){closed=true;for(const job of jobs.values())job.controller.abort();broker.dispose();server.close();}
 return {server,dispose};
}
