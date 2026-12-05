// Actual disposable local Supabase auth and data API; no production user/token is read.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {createClient} from '@supabase/supabase-js';
const {API_URL:url,ANON_KEY:anon,SERVICE_ROLE_KEY:service,DB_URL:db}=process.env;
assert.ok(['http://127.0.0.1:54321','http://localhost:54321'].includes(url));assert.ok(db?.includes('127.0.0.1:54322')||db?.includes('localhost:54322'));
const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const admin=createClient(url,service,opts),a=createClient(url,anon,opts),b=createClient(url,anon,opts),guest=createClient(url,anon,opts);
const ids=[];
const sql=input=>execFileSync('psql',[db,'-X','-v','ON_ERROR_STOP=1','-q'],{input,stdio:['pipe','pipe','pipe']}).toString();
async function user(client){
 const email=randomUUID()+'@example.test',password=randomUUID()+'A!1';
 const made=await admin.auth.admin.createUser({email,password,email_confirm:true});assert.ifError(made.error);ids.push(made.data.user.id);
 const login=await client.auth.signInWithPassword({email,password});assert.ifError(login.error);return {id:made.data.user.id,token:login.data.session.access_token};
}
const rpc=async(client,value)=>{let r;for(let i=0;i<25;i++){r=await client.rpc('psp_private_chart_access_v1');if(r.error?.code!=='PGRST202')break;await new Promise(resolve=>setTimeout(resolve,200));}assert.ifError(r.error);assert.equal(r.data,value);};
try{
 const owner=await user(a),other=await user(b);
 const drawing={id:'retained-h1',kind:'rectangle',points:[{time:1704067200,price:2000},{time:1704070800,price:2010}],color:'#2962ff'};
 const initial=await admin.from('psp_private_chart_drawings').insert([{user_id:owner.id,symbol:'XAUUSD',resolution:'1',drawings:[]},{user_id:owner.id,symbol:'XAUUSD',resolution:'60',drawings:[drawing]},{user_id:other.id,symbol:'XAUUSD',resolution:'1',drawings:[]}]);assert.ifError(initial.error);
 sql(await readFile(new URL('../../supabase/sql/522_private_chart_owner_gate.sql',import.meta.url),'utf8'));sql("notify pgrst, 'reload schema';");
 await rpc(a,false);await rpc(b,false);
 sql("insert into psp_chart_security.owner_config(singleton,user_id) values(true,'"+owner.id+"');");
 await rpc(a,true);await rpc(b,false);const guestRpc=await guest.rpc('psp_private_chart_access_v1');assert.ok(guestRpc.error);
 sql(await readFile(new URL('../../supabase/sql/523_private_chart_owner_storage.sql',import.meta.url),'utf8'));
 const own=await a.from('psp_private_chart_drawings').select('drawings').eq('symbol','XAUUSD').eq('resolution','1').single();assert.ifError(own.error);assert.deepEqual(own.data.drawings,[drawing]);
 const backup=await a.from('psp_private_chart_drawings').select('drawings').eq('symbol','XAUUSD').eq('resolution','60').single();assert.ifError(backup.error);assert.deepEqual(backup.data.drawings,[drawing]);
 const otherRead=await b.from('psp_private_chart_drawings').select('drawings');assert.ifError(otherRead.error);assert.deepEqual(otherRead.data,[]);
 const otherWrite=await b.from('psp_private_chart_drawings').insert({user_id:other.id,symbol:'EURUSD',resolution:'1',drawings:[]});assert.ok(otherWrite.error);
 const privateScript={name:'Owner fixture',source:'//@version=6\nindicator("Fixture")\nplot(close)',pine_version:6,enabled:false};
 const pine=await a.from('psp_private_pine_scripts').insert({...privateScript,user_id:owner.id}).select('id').single();assert.ifError(pine.error);assert.ok(pine.data.id);
 const denied=await b.from('psp_private_pine_scripts').insert({...privateScript,user_id:other.id});assert.ok(denied.error);
 const oldSession=JSON.parse(Buffer.from(owner.token.split('.')[1],'base64url').toString());assert.ok(/^[0-9a-f-]{36}$/.test(oldSession.session_id));
 sql("delete from auth.sessions where id='"+oldSession.session_id+"' and user_id='"+owner.id+"';");
 const old=await fetch(url+'/rest/v1/rpc/psp_private_chart_access_v1',{method:'POST',headers:{apikey:anon,Authorization:'Bearer '+owner.token,'Content-Type':'application/json'},body:'{}'});assert.ok(old.status===401||old.status===403||(old.ok&&await old.json()===false));
 const revoked=await fetch(url+'/rest/v1/psp_private_pine_scripts?select=id',{headers:{apikey:anon,Authorization:'Bearer '+owner.token}});assert.ok(revoked.status===401||revoked.status===403||(revoked.ok&&(await revoked.json()).length===0));
 console.log('PASS actual isolated verified owner token, other authenticated user and guest denial, no-owner fail-closed, legacy H1 rectangle preserved in canonical M1 and backup, owner Pine storage, revoked-session denial.');
}finally{for(const id of ids)await admin.auth.admin.deleteUser(id);}
