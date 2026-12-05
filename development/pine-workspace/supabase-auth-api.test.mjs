// Real local Supabase Auth + PostgREST acceptance; no hosted project or real user data.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {createDrawingStore} from './drawing-store.mjs';
const url=process.env.API_URL,anon=process.env.ANON_KEY,service=process.env.SERVICE_ROLE_KEY;
assert.ok(url&&['http://127.0.0.1:54321','http://localhost:54321'].includes(url),'Refusing non-local database');
assert.ok(anon&&service);
const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const admin=createClient(url,service,opts),a=createClient(url,anon,opts),b=createClient(url,anon,opts),guest=createClient(url,anon,opts);
const ids=[];
async function login(client,label){
 const email=label+'-'+randomUUID()+'@example.test',password=randomUUID()+'A!1';
 const created=await admin.auth.admin.createUser({email,password,email_confirm:true});assert.ifError(created.error);ids.push(created.data.user.id);
 const logged=await client.auth.signInWithPassword({email,password});assert.ifError(logged.error);assert.ok(logged.data.session.access_token);return logged.data.user.id;
}
try{
 const ownerA=await login(a,'a'),ownerB=await login(b,'b');
 const da=createDrawingStore(a),db=createDrawingStore(b);
 const drawing={id:'private-1',kind:'horizontal',points:[{time:1704067200,price:2000}],color:'#2468ac'};
 await da.save('XAUUSD','1',[drawing],ownerA);assert.deepEqual(await da.load('XAUUSD','1'),[drawing]);assert.deepEqual(await db.load('XAUUSD','1'),[]);
 await db.save('XAUUSD','1',[],ownerB);assert.deepEqual(await da.load('XAUUSD','1'),[drawing]);
 const ownBefore=await da.load('XAUUSD','1');
 const crossUpdate=await b.from('psp_private_chart_drawings').update({drawings:[]}).eq('user_id',ownerA).select('user_id');assert.ifError(crossUpdate.error);assert.deepEqual(crossUpdate.data,[]);
 const crossDelete=await b.from('psp_private_chart_drawings').delete().eq('user_id',ownerA).select('user_id');assert.ifError(crossDelete.error);assert.deepEqual(crossDelete.data,[]);
 assert.deepEqual(await da.load('XAUUSD','1'),ownBefore);
 const spoofDrawing=await b.from('psp_private_chart_drawings').upsert({user_id:ownerA,symbol:'XAUUSD',resolution:'1',drawings:[]});assert.ok(spoofDrawing.error);
 for(const table of ['psp_private_chart_drawings']){const res=await guest.from(table).select('*');assert.ok(res.error||res.data?.length===0,'Guest access');}
 await assert.rejects(db.save('XAUUSD','1',[],ownerA),/Account changed/);
 await a.auth.signOut();await assert.rejects(da.load('XAUUSD','1'),/Sign in/);
 console.log('PASS real Supabase sign-in tokens, private drawing CRUD, restore, cross-account spoofing, guest and sign-out isolation');
}finally{
 for(const id of ids)await admin.auth.admin.deleteUser(id);
}
