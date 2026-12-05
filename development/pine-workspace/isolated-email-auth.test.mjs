// Real local Supabase registration, verification and password recovery via local Mailpit.
// No production credentials, real recipients, external email delivery or authentication bypass.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
const url=process.env.API_URL,mail=new URL(process.env.PSP_MAILPIT_URL||'http://invalid');
assert.ok(['http://127.0.0.1:54321','http://localhost:54321'].includes(url),'Refusing non-local Supabase');
assert.equal(mail.hostname,'127.0.0.1');assert.equal(mail.protocol,'http:');
const anon=process.env.ANON_KEY,service=process.env.SERVICE_ROLE_KEY;assert.ok(anon&&service);
const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const admin=createClient(url,service,opts),user=createClient(url,anon,opts),recovery=createClient(url,anon,opts);
const email='auth-acceptance-'+randomUUID()+'@example.test',oldPassword=randomUUID()+'!Aa1',newPassword=randomUUID()+'!Bb2',redirectTo='http://127.0.0.1:3000';
let uid;
async function verificationLink(type){
 const end=Date.now()+20000;
 while(Date.now()<end){
  const list=await fetch(new URL('/api/v1/messages',mail),{signal:AbortSignal.timeout(3000)});
  if(list.ok){
   const rows=(await list.json()).messages||[];
   for(const item of rows.filter(m=>m.To?.some(t=>t.Address===email))){
    const response=await fetch(new URL('/api/v1/message/'+encodeURIComponent(item.ID),mail),{signal:AbortSignal.timeout(3000)});
    if(!response.ok)continue;
    const msg=await response.json(),html=String(msg.HTML||'').replaceAll('&amp;','&');
    for(const match of html.matchAll(/href=["']([^"']+)["']/gi)){
     let link;try{link=new URL(match[1]);}catch{continue;}
     if(!['127.0.0.1','localhost'].includes(link.hostname)||link.port!=='54321'||link.pathname!=='/auth/v1/verify'||link.searchParams.get('type')!==type)continue;
     return link;
    }
   }
  }
  await new Promise(r=>setTimeout(r,500));
 }
 throw Error('Local verification email not delivered for '+type);
}
async function follow(type){
 const link=await verificationLink(type);
 const response=await fetch(link,{redirect:'manual',signal:AbortSignal.timeout(5000)});
 assert.ok([302,303,307].includes(response.status),'Verification link did not redirect');
 const destination=new URL(response.headers.get('location'),redirectTo);
 assert.ok(['127.0.0.1','localhost'].includes(destination.hostname),'Non-local recovery destination refused');
 const fragment=new URLSearchParams(destination.hash.slice(1));
 assert.ok(!fragment.has('error')&&!destination.searchParams.has('error'),'Auth verification failed');
 return fragment;
}
try{
 const signup=await user.auth.signUp({email,password:oldPassword,options:{emailRedirectTo:redirectTo}});
 assert.ok(!signup.error&&signup.data.user?.id,'Local registration failed');uid=signup.data.user.id;
 assert.equal(signup.data.session,null,'Unverified registration must not issue session');
 const unverified=await user.auth.signInWithPassword({email,password:oldPassword});
 assert.ok(unverified.error&&!unverified.data.session,'Unverified login must be rejected');
 await follow('signup');
 const login=await user.auth.signInWithPassword({email,password:oldPassword});
 assert.ok(!login.error&&login.data.user.id===uid&&!!login.data.session,'Verified account login failed');
 await user.auth.signOut();
 await new Promise(r=>setTimeout(r,1200));
 const request=await recovery.auth.resetPasswordForEmail(email,{redirectTo});
 assert.ok(!request.error,'Local password reset request failed');
 const tokens=await follow('recovery'),access=tokens.get('access_token'),refresh=tokens.get('refresh_token');
 assert.ok(!!access&&!!refresh,'Recovery session not issued');
 const session=await recovery.auth.setSession({access_token:access,refresh_token:refresh});
 assert.ok(!session.error&&session.data.user.id===uid,'Recovery session identity mismatch');
 const update=await recovery.auth.updateUser({password:newPassword});assert.ok(!update.error,'Password update failed');
 await recovery.auth.signOut();
 const rejected=await user.auth.signInWithPassword({email,password:oldPassword});
 assert.ok(rejected.error&&!rejected.data.session,'Old password still accepted');
 const accepted=await user.auth.signInWithPassword({email,password:newPassword});
 assert.ok(!accepted.error&&accepted.data.user.id===uid,'New password did not work');
 await user.auth.signOut();
 console.log('PASS actual isolated registration, email verification, rejected unconfirmed login, password recovery, old password rejection and new login');
}finally{if(uid)await admin.auth.admin.deleteUser(uid);}
