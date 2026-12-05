// Actual local Supabase Auth + HTTP endpoint + real container execution.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {createRuntimeService,createSupabaseVerifier} from './runtime-service.mjs';
import {createIsolatedBroker} from './isolated-broker.mjs';
import {createHostedPineRuntime} from './hosted-runtime.mjs';
const url=process.env.API_URL,anon=process.env.ANON_KEY,key=process.env.SERVICE_ROLE_KEY;
assert.ok(['http://127.0.0.1:54321','http://localhost:54321'].includes(url));assert.ok(anon&&key);
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const admin=createClient(url,key,options),a=createClient(url,anon,options),b=createClient(url,anon,options),ids=[];
let svc;
async function login(client){const email=randomUUID()+'@example.test',password=randomUUID()+'Aa1!';const made=await admin.auth.admin.createUser({email,password,email_confirm:true});assert.ifError(made.error);ids.push(made.data.user.id);const signed=await client.auth.signInWithPassword({email,password});assert.ifError(signed.error);return signed.data.session;}
const candles=Array.from({length:24},(_,i)=>({openTime:1704067200000+i*60000,closeTime:1704067259999+i*60000,open:100+i,high:102+i,low:99+i,close:101+i,volume:100}));
const source='//@version=6\nindicator("Fixture",overlay=true)\nplot(ta.sma(close,3),"SMA")';
try{
 const sa=await login(a),sb=await login(b),claims=JSON.parse(Buffer.from(sa.access_token.split('.')[1],'base64url').toString());
 const broker=createIsolatedBroker({image:'psp-pine-fixture',concurrency:1,perAccount:2});
 svc=createRuntimeService({broker,verify:createSupabaseVerifier({url,publicKey:anon,issuer:claims.iss}),origin:'https://www.pipsepaisa.com',enabled:true,ratePerMinute:8});
 await new Promise(r=>svc.server.listen(0,'127.0.0.1',r));const endpoint='http://127.0.0.1:'+svc.server.address().port;
 const call=(id,token,method='POST',body={source,candles},origin='https://www.pipsepaisa.com')=>fetch(endpoint+'/v1/jobs/'+id,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',Origin:origin},...(method==='POST'?{body:JSON.stringify(body)}:{})});
 assert.equal((await call(randomUUID(),'bad')).status,401);
 const forged=sa.access_token.slice(0,-8)+'abcdefgh';assert.equal((await call(randomUUID(),forged)).status,401);
 assert.equal((await call(randomUUID(),sa.access_token,'POST',{source,candles},'https://evil.example')).status,403);
 assert.equal((await call(randomUUID(),sa.access_token,'POST',{source,candles,account:sb.user.id})).status,400);
 const adapter=createHostedPineRuntime({client:a,endpoint,owner:sa.user.id});
 assert.equal((await adapter.run({source,candles})).find(x=>x.title==='SMA').points.at(-1).value,123);
 const id=randomUUID(),execution=call(id,sa.access_token);
 // Wait for actual broker admission, rather than relying on timing.
 const deadline=Date.now()+5000;while(broker.stats().active===0&&Date.now()<deadline)await new Promise(r=>setTimeout(r,5));
 assert.equal(broker.stats().active,1);
 assert.equal((await call(id,sb.access_token,'DELETE')).status,404);
 const result=await execution;assert.equal(result.status,200);assert.equal((await result.json()).plots.find(x=>x.title==='SMA').points.at(-1).value,123);
 const second=randomUUID(),work=call(second,sa.access_token);
 const deadline2=Date.now()+5000;while(broker.stats().active===0&&Date.now()<deadline2)await new Promise(r=>setTimeout(r,5));
 assert.equal((await call(second,sa.access_token,'DELETE')).status,202);
 assert.equal((await work).status,409);
 assert.equal((await call(randomUUID(),sb.access_token)).status,200);
 await a.auth.signOut();await assert.rejects(adapter.run({source,candles}),/closed|changed/i);adapter.dispose();
 console.log('PASS actual Supabase tokens, HTTP execution, CORS, account spoof rejection, cross-account cancellation denial, own cancellation and recovery');
}finally{svc?.dispose();for(const id of ids)await admin.auth.admin.deleteUser(id);}
