// Real local Supabase Auth + PostgREST acceptance; no hosted project or real user data.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {createPrivatePineStore} from './private-store.mjs';
import {createDrawingStore} from './drawing-store.mjs';
const url=process.env.API_URL,anon=process.env.ANON_KEY,service=process.env.SERVICE_ROLE_KEY;
assert.ok(url&&['http://127.0.0.1:54321','http://localhost:54321'].includes(url),'Refusing non-local database');
assert.ok(anon&&service);
const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const admin=createClient(url,service,opts),a=createClient(url,anon,opts),b=createClient(url,anon,opts),guest=createClient(url,anon,opts);
const source='//@version=6\nindicator("Test",overlay=true)\nplot(close)';
const ids=[];
async function login(client,label){
 const email=label+'-'+randomUUID()+'@example.test',password=randomUUID()+'A!1';
 const created=await admin.auth.admin.createUser({email,password,email_confirm:true});assert.ifError(created.error);ids.push(created.data.user.id);
 const logged=await client.auth.signInWithPassword({email,password});assert.ifError(logged.error);assert.ok(logged.data.session.access_token);return logged.data.user.id;
}
try{
 const ownerA=await login(a,'a'),ownerB=await login(b,'b');
 const sa=createPrivatePineStore(a),sb=createPrivatePineStore(b);
 const da=createDrawingStore(a),db=createDrawingStore(b);
 const longSource=source+'\n// '+'x'.repeat(120224);
 const large=await sa.save({name:'Large synthetic source',source:longSource},ownerA);
 assert.equal(large.source,longSource);
 assert.equal((await sa.list()).find(x=>x.id===large.id).source,longSource);
 await sa.remove(large.id,ownerA);
 const first=await sa.save({name:'A only',source,display_settings:{lineColor:'#2468ac',lineWidth:4}},ownerA);
 await sa.setEnabled(first.id,true,ownerA);
 const second=await sb.save({name:'B only',source},ownerB);
 assert.deepEqual((await sa.list()).map(x=>x.id),[first.id]);
 assert.deepEqual((await sb.list()).map(x=>x.id),[second.id]);
 assert.equal((await sa.list())[0].enabled,true);
 assert.deepEqual((await sa.list())[0].display_settings,{lineColor:'#2468ac',lineWidth:4});
 const read=await b.from('psp_private_pine_scripts').select('*').eq('id',first.id);assert.ifError(read.error);assert.deepEqual(read.data,[]);
 const update=await b.from('psp_private_pine_scripts').update({name:'stolen'}).eq('id',first.id).select('id');assert.ifError(update.error);assert.deepEqual(update.data,[]);
 const del=await b.from('psp_private_pine_scripts').delete().eq('id',first.id).select('id');assert.ifError(del.error);assert.deepEqual(del.data,[]);
 const spoof=await b.from('psp_private_pine_scripts').insert({user_id:ownerA,name:'spoof',source,pine_version:6});assert.ok(spoof.error);
 const drawing={id:'private-1',kind:'horizontal',points:[{time:1704067200,price:2000}],color:'#2468ac'};
 await da.save('XAUUSD','1',[drawing],ownerA);assert.deepEqual(await da.load('XAUUSD','1'),[drawing]);assert.deepEqual(await db.load('XAUUSD','1'),[]);
 await db.save('XAUUSD','1',[],ownerB);assert.deepEqual(await da.load('XAUUSD','1'),[drawing]);
 const spoofDrawing=await b.from('psp_private_chart_drawings').upsert({user_id:ownerA,symbol:'XAUUSD',resolution:'1',drawings:[]});assert.ok(spoofDrawing.error);
 for(const table of ['psp_private_pine_scripts','psp_private_chart_drawings']){const res=await guest.from(table).select('*');assert.ok(res.error||res.data?.length===0,'Guest access');}
 await assert.rejects(sb.save({name:'Wrong account',source},ownerA),/Account changed/);
 await a.auth.signOut();await assert.rejects(sa.list(),/Sign in/);
 console.log('PASS real Supabase sign-in tokens, private indicator CRUD, settings and restore, drawings, cross-account spoofing, guest and sign-out isolation');
}finally{
 for(const id of ids)await admin.auth.admin.deleteUser(id);
}
