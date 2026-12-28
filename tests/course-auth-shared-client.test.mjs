import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const authSource = fs.readFileSync('course-auth-path-v207.js','utf8');
const enrollmentSource = fs.readFileSync('course-enrollment.js','utf8');
const storage = () => { const data = new Map(); return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,String(v)),removeItem:k=>data.delete(k)}; };
function fixture(signedIn=false,existing=false,fundamentalOpen=true) {
  const clients=[], queries=[], redirects=[], sessionReads=[], alerts=[];
  function newClient() {
    const id=clients.length;
    const client={auth:{async getSession(){sessionReads.push(id);return {data:{session:signedIn?{user:{id:'test-fixture'}}:null}};}},from(table){queries.push({id,table});return {select(){return {async order(){return {data:[],error:null}},eq(){return {async maybeSingle(){return {data:{enrollment_open:fundamentalOpen},error:null}}}}}}};}};
    clients.push(client);return client;
  }
  const window={alert:message=>alerts.push(message),supabase:{createClient(){return newClient();}}};
  if(existing)window.sb=newClient();
  const context=vm.createContext({window,document:{readyState:'complete',addEventListener(){},querySelectorAll(){return [];}},location:{pathname:'/courses/',search:'',assign:(url)=>redirects.push(url)},sessionStorage:storage(),localStorage:storage(),URLSearchParams,console});
  return {context,window,clients,queries,redirects,sessionReads,alerts};
}
const run=(src,f)=>vm.runInContext(src,f.context,{timeout:1000});
test('catalog initializes first; anonymous CTA reuses the catalog session client and preserves active batch',async()=>{
  const f=fixture();run(enrollmentSource,f);run(authSource,f);
  await f.window.PSPCourseAuthFlow.cta('basic-b3');
  assert.equal(f.clients.length,1);
  assert.equal(f.queries[0].id,f.sessionReads[0]);
  const url=new URL(f.redirects[0],'https://www.pipsepaisa.com');
  assert.equal(url.pathname,'/sign-in');assert.equal(url.searchParams.get('psp_course'),'basic-b5');
});
test('CTA initializes first; later catalog code reuses the same authenticated client',async()=>{
  const f=fixture(true);run(authSource,f);
  assert.equal(await f.window.PSPCourseAuthFlow.hasSession(),true);
  run(enrollmentSource,f);await f.window.PSPCourseAuthFlow.hasSession();
  assert.equal(f.clients.length,1);
  assert.equal(f.queries[0].id,f.sessionReads[0]);
  const opened=[];f.window.openCourseEnrollment=key=>opened.push(key);
  await f.window.PSPCourseAuthFlow.cta('fundamental-b2');
  assert.deepEqual(opened,['fundamental-b3']);assert.equal(f.redirects.length,0);
});
test('existing app session client is preferred without a new client',async()=>{
  const f=fixture(true,true);run(enrollmentSource,f);run(authSource,f);
  assert.equal(await f.window.PSPCourseAuthFlow.hasSession(),true);
  assert.equal(f.clients.length,1);assert.equal(f.queries[0].id,f.sessionReads[0]);
});
test('standalone auth route continues to work without catalog script',async()=>{
  const f=fixture();run(authSource,f);await f.window.PSPCourseAuthFlow.cta('vsa');
  assert.equal(f.clients.length,1);assert.match(f.redirects[0],/psp_course=vsa/);
});
test('course page refreshes both asset versions together',()=>{
  const html=fs.readFileSync('courses/index.html','utf8');
  assert.match(html,/course-enrollment\.js\?v=20261228-fundamental-closed/);
  assert.match(html,/course-auth-path-v207\.js\?v=20261228-fundamental-closed/);
});

test('closed Fundamental alias cannot auto-open or redirect into enrollment',async()=>{
 const f=fixture(true,false,false);run(authSource,f);
 const opened=[];f.window.openCourseEnrollment=k=>opened.push(k);
 assert.equal(await f.window.PSPCourseAuthFlow.cta('fundamental-b2'),false);
 assert.deepEqual(opened,[]);assert.deepEqual(f.redirects,[]);
 assert.match(f.alerts[0],/currently closed/);
});
