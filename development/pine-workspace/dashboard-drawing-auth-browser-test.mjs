// Actual Supabase Auth + PostgREST with real dashboard mount functions in a disposable browser shell.
// No production credentials, no Pine runtime, no mocked database.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createClient} from '@supabase/supabase-js';
const url=process.env.API_URL,anon=process.env.ANON_KEY,service=process.env.SERVICE_ROLE_KEY;
assert.ok(['http://127.0.0.1:54321','http://localhost:54321'].includes(url),'Non-local Supabase refused');assert.ok(anon&&service);
const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
const source=await readFile('../../user-app-core-v29.js','utf8');
const start=source.indexOf('  function pspInstallAdvancedChartsPreview(){'),end=source.indexOf('  function showPage(page, el) {',start);
assert.ok(start>=0&&end>start);
const shell=source.slice(start,end)+`
const sb=window.supabase.createClient(${JSON.stringify(url)},${JSON.stringify(anon)});
let currentUser=null;
function showPage(page){pspSetAdvancedPreviewActive(page==='advancedcharts');document.getElementById('page-charts').hidden=page!=='charts';}
async function enter(user){currentUser=user;pspInstallAdvancedChartsPreview();if(user)showPage('advancedcharts');}
window.fixtureLogin=async(email,password)=>{const result=await sb.auth.signInWithPassword({email,password});if(result.error)throw result.error;await enter(result.data.user);return currentUser.id;};
window.fixtureLogout=async()=>{pspSetAdvancedPreviewActive(false);currentUser=null;const {error}=await sb.auth.signOut();if(error)throw error;};
window.fixtureReady=(async()=>{const {data}=await sb.auth.getSession();if(data.session)await enter(data.session.user);})();
window.fixtureRows=async(symbol='XAUUSD',resolution='1')=>{const {data,error}=await sb.from('psp_private_chart_drawings').select('drawings').eq('symbol',symbol).eq('resolution',resolution).maybeSingle();if(error)throw error;return data?.drawings||[];};
document.querySelector('[data-page="charts"]').onclick=()=>showPage('charts');
`;
const ids=[];
async function account(label){const email=label+'-'+randomUUID()+'@example.test',password=randomUUID()+'!A9';const result=await admin.auth.admin.createUser({email,password,email_confirm:true});assert.ifError(result.error);ids.push(result.data.user.id);return {email,password,id:result.data.user.id};}
const server=createServer(async(req,res)=>{
 try{
 const path=new URL(req.url,'http://localhost').pathname;
 res.setHeader('Access-Control-Allow-Origin','*');
 if(path==='/'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="sidebar"><button class="menu-item" data-page="charts">Original Live Charts</button></div><div id="page-charts"><div id="original">Original chart fixture</div></div><script src="/supabase.js"></script><script type="module" src="/shell.js"></script>');}
 if(path==='/supabase.js'){res.setHeader('Content-Type','application/javascript');return res.end(await readFile('node_modules/@supabase/supabase-js/dist/umd/supabase.js'));}
 if(path==='/shell.js'){res.setHeader('Content-Type','application/javascript');return res.end(shell);}
 if(path==='/advanced-chart-preview/'){res.setHeader('Content-Type','text/html');return res.end(await readFile('../../advanced-chart-preview/index.html'));}
 if(['/advanced-chart-preview/preview.js','/advanced-chart-preview/drawing-client.js'].includes(path)){res.setHeader('Content-Type','application/javascript');return res.end(await readFile('../..'+path));}
 if(/^\/development\/pine-workspace\/[a-z-]+\.mjs$/.test(path)){res.setHeader('Content-Type','application/javascript');return res.end(await readFile('.'+path.slice('/development/pine-workspace'.length)));}
 res.statusCode=404;res.end();
 }catch(e){console.log('Fixture request error:',e.message);res.statusCode=500;res.end();}
});
let browser;
try{
 const A=await account('drawing-a'),B=await account('drawing-b');
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const site='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true});
 const desktop=await browser.newContext({viewport:{width:1440,height:900},timezoneId:'Asia/Kuala_Lumpur'});
 const mobile=await browser.newContext({viewport:{width:390,height:844},timezoneId:'Asia/Karachi',isMobile:true,hasTouch:true});
 const page=await desktop.newPage(),phone=await mobile.newPage();
 for(const tab of [page,phone])tab.on('pageerror',e=>console.log('Browser error:',e.message));
 async function login(tab,account){await tab.goto(site);await tab.waitForFunction(()=>typeof window.fixtureLogin==='function');await tab.evaluate(async x=>{await window.fixtureReady;return window.fixtureLogin(x.email,x.password);},account);}
 async function ready(tab){const frame=tab.frameLocator('iframe[title="Advanced Charts live market preview"]');await frame.locator('.drawing-note').filter({hasText:/^Cloud saved$/}).waitFor({timeout:45000});await frame.locator('#price').filter({hasText:/[0-9]/}).waitFor({timeout:45000});return frame;}
 await login(page,A);let frame=await ready(page);
 await frame.locator('[data-drawing="horizontal"]').click();await frame.locator('#chart').click({position:{x:160,y:100}});
 await page.waitForFunction(async()=> (await window.fixtureRows()).length===1);
 await frame.locator('.drawing-note').filter({hasText:/^Cloud saved$/}).waitFor();
 await page.reload();frame=await ready(page);
 assert.equal(await page.evaluate(async()=> (await window.fixtureRows()).length),1);
 await page.getByRole('button',{name:'Original Live Charts'}).click();assert.equal(await page.locator('iframe').count(),0);assert.ok(await page.locator('#original').isVisible());
 await page.locator('[data-page="advancedcharts"]').click();frame=await ready(page);
 await page.evaluate(()=>window.fixtureLogout());assert.equal(await page.locator('iframe').count(),0);
 await login(phone,A);let mobileFrame=await ready(phone);
 assert.equal(await phone.evaluate(async()=> (await window.fixtureRows()).length),1);
 await mobileFrame.locator('#draw-undo').click();await phone.waitForFunction(async()=> (await window.fixtureRows()).length===0);
 await mobileFrame.locator('[data-drawing="horizontal"]').click();await mobileFrame.locator('#chart').click({position:{x:110,y:100}});
 await phone.waitForFunction(async()=> (await window.fixtureRows()).length===1);await mobileFrame.locator('.drawing-note').filter({hasText:/^Cloud saved$/}).waitFor();
 await phone.evaluate(()=>window.fixtureLogout());await login(phone,B);mobileFrame=await ready(phone);
 assert.deepEqual(await phone.evaluate(()=>window.fixtureRows()),[]);
 const {data,error}=await admin.from('psp_private_chart_drawings').select('drawings').eq('user_id',A.id).eq('symbol','XAUUSD').eq('resolution','1').single();assert.ifError(error);assert.equal(data.drawings.length,1);
 console.log('PASS real Supabase authenticated dashboard mount functions, cross-device restore, navigation, logout and account isolation');
}finally{if(browser)await browser.close();server.close();for(const id of ids)await admin.auth.admin.deleteUser(id);}
