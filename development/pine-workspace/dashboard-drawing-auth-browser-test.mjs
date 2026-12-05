// Actual Supabase Auth + PostgREST with real dashboard mount functions in a disposable browser shell.
// No production credentials, no Pine runtime, no mocked database.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {chromium} from 'playwright';
import {createClient} from '@supabase/supabase-js';
const url=process.env.API_URL,anon=process.env.ANON_KEY,service=process.env.SERVICE_ROLE_KEY;
assert.ok(['http://127.0.0.1:54321','http://localhost:54321'].includes(url),'Non-local Supabase refused');assert.ok(anon&&service);
const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
const currentRoot=resolve('../..'),rollbackRoot=process.env.PSP_ROLLBACK_ROOT;
let releaseRoot=currentRoot;
async function shellFor(dir){
const source=await readFile(resolve(dir,'user-app-core-v29.js'),'utf8');
const start=source.indexOf('  function pspInstallAdvancedChartsPreview(){'),end=source.indexOf('  function showPage(page, el) {',start);
assert.ok(start>=0&&end>start);
return source.slice(start,end)+`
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
}
const currentShell=await shellFor(currentRoot),previousShell=rollbackRoot?await shellFor(rollbackRoot):null;
const ids=[];
async function account(label){const email=label+'-'+randomUUID()+'@example.test',password=randomUUID()+'!A9';const result=await admin.auth.admin.createUser({email,password,email_confirm:true});assert.ifError(result.error);ids.push(result.data.user.id);return {email,password,id:result.data.user.id};}
const server=createServer(async(req,res)=>{
 try{
 const path=new URL(req.url,'http://localhost').pathname;
 res.setHeader('Access-Control-Allow-Origin','*');res.setHeader('Cache-Control','no-store');
 if(path==='/'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><div id="sidebar"><button class="menu-item" data-page="charts">Original Live Charts</button></div><div id="page-charts"><div id="original">Original chart fixture</div></div><script src="/supabase.js"></script><script type="module" src="/shell.js"></script>');}
 if(path==='/supabase.js'){res.setHeader('Content-Type','application/javascript');return res.end(await readFile('node_modules/@supabase/supabase-js/dist/umd/supabase.js'));}
 if(path==='/shell.js'){res.setHeader('Content-Type','application/javascript');return res.end(releaseRoot===currentRoot?currentShell:previousShell);}
 if(path==='/advanced-chart-preview/'){res.setHeader('Content-Type','text/html');return res.end(await readFile(resolve(releaseRoot,'advanced-chart-preview/index.html')));}
 if(['/advanced-chart-preview/preview.js','/advanced-chart-preview/drawing-client.js','/advanced-chart-preview/biquote-core.js','/advanced-chart-preview/chart-core.js'].includes(path)){res.setHeader('Content-Type','application/javascript');return res.end(await readFile(resolve(releaseRoot,path.slice(1))));}
 if(/^\/development\/pine-workspace\/[a-z-]+\.mjs$/.test(path)){res.setHeader('Content-Type','application/javascript');return res.end(await readFile(resolve(releaseRoot,path.slice(1))));}
 res.statusCode=404;res.end();
 }catch(e){console.log('Fixture request error:',e.message);res.statusCode=500;res.end();}
});
// Playwright waitForFunction treats a returned Promise as truthy before it resolves.
// Explicitly await actual PostgREST state on each poll rather than accepting a false handle.
async function waitDb(tab,predicate,arg){
 const deadline=Date.now()+30000;
 while(Date.now()<deadline){
  if(await tab.evaluate(predicate,arg)===true)return;
  await new Promise(r=>setTimeout(r,100));
 }
 throw Error('Expected authenticated database state was not observed');
}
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
 async function ready(tab){const frame=tab.frameLocator('iframe[title="Advanced Charts live market preview"]');await frame.locator('.drawing-note').filter({hasText:/^Cloud saved$/}).waitFor({timeout:45000});await frame.locator('#price').filter({hasText:/[0-9]/}).waitFor({timeout:45000});await frame.locator('#history-status[data-state="available"]').waitFor({state:'attached',timeout:45000});return frame;}
 await login(page,A);let frame=await ready(page);
 const root=page.getByRole('region',{name:'Private Pine scripts'});
 await root.getByRole('button',{name:'Save Script'}).waitFor();
 assert.equal(await root.getByRole('button',{name:'Add to Chart'}).count(),0);
 assert.equal(await root.getByRole('button',{name:'Validate',exact:true}).count(),0);
 await root.getByRole('textbox',{name:'Indicator name'}).fill('Private draft A');
 const privateSource='//@version=6\nindicator("Private draft")\nplot(close)';
 await root.getByRole('textbox',{name:'Pine Script source'}).fill(privateSource);
 await root.getByRole('button',{name:'Save Script'}).click();
 await root.getByRole('status').filter({hasText:'Private script saved.'}).waitFor();
 const savedId=await root.getByRole('combobox',{name:'Saved indicators'}).inputValue();
 assert.ok(savedId);
 await root.getByRole('button',{name:'Duplicate',exact:true}).click();await root.getByRole('status').filter({hasText:'Private script duplicated.'}).waitFor();
 const duplicateId=await root.getByRole('combobox',{name:'Saved indicators'}).inputValue();assert.notEqual(duplicateId,savedId);
 await root.getByRole('combobox',{name:'Saved indicators'}).selectOption(savedId);assert.equal(await root.getByRole('textbox',{name:'Pine Script source'}).inputValue(),privateSource);
 // Real storage-only editor controls and failed-edit protection.
 const sourceBox=root.getByRole('textbox',{name:'Pine Script source'});
 await root.locator('.pine-highlight span').first().waitFor({state:'attached'});
 await root.getByRole('textbox',{name:'Find in Pine source'}).fill('Private draft');
 await root.getByRole('button',{name:'Find next'}).click();
 assert.equal(await sourceBox.evaluate(el=>el.value.slice(el.selectionStart,el.selectionEnd)),'Private draft');
 const changed=privateSource+'\n// unsaved edit';
 await sourceBox.fill(changed);await root.getByRole('button',{name:'Undo edit'}).click();
 assert.equal(await sourceBox.inputValue(),privateSource);
 await root.getByRole('button',{name:'Redo edit'}).click();assert.equal(await sourceBox.inputValue(),changed);
 await sourceBox.fill('not a versioned Pine script');await root.getByRole('button',{name:'Save Script'}).click();
 await root.getByRole('status').filter({hasText:'Paste Pine Script beginning'}).waitFor();
 const untouched=await admin.from('psp_private_pine_scripts').select('source').eq('user_id',A.id).eq('id',savedId).single();
 assert.ifError(untouched.error);assert.equal(untouched.data.source,privateSource);
 await root.getByRole('combobox',{name:'Saved indicators'}).selectOption(duplicateId);
 await root.getByRole('combobox',{name:'Saved indicators'}).selectOption(savedId);
 assert.equal(await sourceBox.inputValue(),privateSource);
 console.log('PASS real storage-only editor highlighting, search, undo/redo and failed-edit protection');


 await frame.locator('[data-drawing="horizontal"]').click();await frame.locator('#chart').click({position:{x:160,y:100}});
 await waitDb(page,async()=> (await window.fixtureRows()).length===1);
 await frame.locator('.drawing-note').filter({hasText:/^Cloud saved$/}).waitFor();
 const initialDrawing=(await page.evaluate(()=>window.fixtureRows()))[0];
 for(const [i,kind] of ['trendline','rectangle','fibonacci'].entries()){
  await frame.locator('[data-drawing="'+kind+'"]').click();
  await frame.locator('#chart').click({position:{x:145,y:95}});await frame.locator('#chart').click({position:{x:230,y:155}});
  await waitDb(page,async n=>(await window.fixtureRows()).length===n,i+2);
  await frame.locator('.drawing-note').filter({hasText:/^Cloud saved$/}).waitFor();
 }
 const allDrawings=await page.evaluate(()=>window.fixtureRows());
 assert.deepEqual(allDrawings.map(x=>x.kind).sort(),['fibonacci','horizontal','rectangle','trendline']);
 await page.reload();frame=await ready(page);
 for(const item of allDrawings)await frame.locator('#draw-select option[value="'+item.id+'"]').waitFor({state:'attached'});
 const trend=allDrawings.find(x=>x.kind==='trendline');
 await frame.locator('#draw-select').selectOption(trend.id);await frame.locator('#draw-color').fill('#2468ac');
 await waitDb(page,async id=>(await window.fixtureRows()).find(x=>x.id===id)?.color==='#2468ac',trend.id);
 await frame.locator('.drawing-note').filter({hasText:/^Cloud saved$/}).waitFor();
 await frame.locator('#draw-edit').click();await frame.locator('#chart').click({position:{x:180,y:130}});await frame.locator('#chart').click({position:{x:260,y:180}});
 await waitDb(page,async old=>{const updated=(await window.fixtureRows()).find(x=>x.id===old.id);return !!updated&&JSON.stringify(updated.points)!==JSON.stringify(old.points);},trend);
 await frame.locator('.drawing-note').filter({hasText:/^Cloud saved$/}).waitFor();
 for(const item of allDrawings.filter(x=>x.id!==initialDrawing.id)){
  await frame.locator('#draw-select').selectOption(item.id);await frame.locator('#draw-delete').click();
  await waitDb(page,async id=>!(await window.fixtureRows()).some(x=>x.id===id),item.id);
  await frame.locator('.drawing-note').filter({hasText:/^Cloud saved$/}).waitFor();
 }
 assert.deepEqual(await page.evaluate(()=>window.fixtureRows()),[initialDrawing]);
 console.log('PASS real cloud database drawing types, edit, color, delete and reload restoration');
 await page.reload();frame=await ready(page);
 assert.equal(await page.evaluate(async()=> (await window.fixtureRows()).length),1);
 // Explicit feature-level rollback in the actual dashboard mount, not a production toggle.
 async function remount(tab){
  await tab.getByRole('button',{name:'Original Live Charts'}).click();
  assert.equal(await tab.locator('iframe').count(),0);
  assert.ok(await tab.locator('#original').isVisible());
  await tab.locator('[data-page="advancedcharts"]').click();
 }
 await page.evaluate(()=>{window.__pspPrivateScriptsEnabled=false;});
 await remount(page);frame=await ready(page);
 assert.equal(await page.getByRole('region',{name:'Private Pine scripts'}).count(),0);
 assert.equal(await page.evaluate(async()=> (await window.fixtureRows()).length),1);
 await page.evaluate(()=>{window.__pspPrivateScriptsEnabled=true;window.__pspCloudDrawingsEnabled=false;});
 await remount(page);frame=page.frameLocator('iframe[title="Advanced Charts live market preview"]');
 await frame.locator('#history-status[data-state="available"]').waitFor({state:'attached',timeout:45000});
 await frame.locator('#price').filter({hasText:/[0-9]/}).waitFor({timeout:45000});
 await root.getByRole('combobox',{name:'Saved indicators'}).locator('option[value="'+savedId+'"]').waitFor({state:'attached'});
 await root.getByRole('combobox',{name:'Saved indicators'}).selectOption(savedId);
 assert.equal(await root.getByRole('textbox',{name:'Pine Script source'}).inputValue(),privateSource);
 // Session-only drawing remains usable while cloud persistence is disabled.
 await frame.locator('[data-drawing="horizontal"]').click();
 await frame.locator('#chart').click({position:{x:160,y:100}});
 await frame.locator('#draw-select option').nth(1).waitFor({state:'attached'});
 assert.equal(await page.evaluate(async()=> (await window.fixtureRows()).length),1);
 await page.evaluate(()=>{window.__pspCloudDrawingsEnabled=true;});
 await remount(page);frame=await ready(page);
 assert.equal(await page.evaluate(async()=> (await window.fixtureRows()).length),1);
 await root.getByRole('combobox',{name:'Saved indicators'}).locator('option[value="'+savedId+'"]').waitFor({state:'attached'});
 console.log('PASS independent script-storage and drawing-persistence rollback switches; chart history, session drawing, stored source and cloud records preserved');
 // Switch the actual release files on the same origin and disposable database.
 // No database rollback or production hosting change is performed.
 if(rollbackRoot){
  const before=await page.evaluate(()=>window.fixtureRows());
  for(const dir of [rollbackRoot,currentRoot]){
   releaseRoot=dir;await page.reload();frame=await ready(page);
   await root.getByRole('combobox',{name:'Saved indicators'}).locator('option[value="'+savedId+'"]').waitFor({state:'attached'});
   await root.getByRole('combobox',{name:'Saved indicators'}).selectOption(savedId);
   assert.equal(await root.getByRole('textbox',{name:'Pine Script source'}).inputValue(),privateSource);
   assert.deepEqual(await page.evaluate(()=>window.fixtureRows()),before);
   assert.equal(await root.getByRole('button',{name:'Add to Chart'}).count(),0);
   await frame.locator('#draw-select option').nth(1).waitFor({state:'attached'});
  }
  console.log('PASS isolated previous deployed release rollback and forward restore; exact private source and drawing records preserved on unchanged schema');
 }

 // Fault injection affects only public provider traffic; real isolated Auth and storage remain online.
 const savedDrawings=await page.evaluate(()=>window.fixtureRows());
 const providerRoute='https://biquote.io/**',blockProvider=route=>route.abort();
 await page.route(providerRoute,blockProvider);
 try{
  await remount(page);frame=page.frameLocator('iframe[title="Advanced Charts live market preview"]');
  await frame.locator('#history-status[data-state="unavailable"]').waitFor({state:'attached',timeout:45000});
  await frame.locator('#symbol').selectOption('EURUSD');
  await frame.locator('[data-resolution="5"]').click();
  await frame.locator('#history-status[data-state="unavailable"]').waitFor({state:'attached',timeout:45000});
  assert.equal(await frame.locator('#symbol').inputValue(),'EURUSD');
  assert.equal(await frame.locator('#resolution').inputValue(),'5');
  assert.equal(await frame.locator('#status').filter({hasText:/^Live(?: · 1s)?$/}).count(),0);
  await root.getByRole('combobox',{name:'Saved indicators'}).locator('option[value="'+savedId+'"]').waitFor({state:'attached'});
  await root.getByRole('combobox',{name:'Saved indicators'}).selectOption(savedId);
  assert.equal(await root.getByRole('textbox',{name:'Pine Script source'}).inputValue(),privateSource);
  assert.deepEqual(await page.evaluate(()=>window.fixtureRows()),savedDrawings);
  assert.equal(await root.getByRole('button',{name:'Add to Chart'}).count(),0);
 }finally{await page.unroute(providerRoute,blockProvider);}
 await frame.locator('#retry').click();
 await frame.locator('#history-status[data-state="available"]').waitFor({state:'attached',timeout:45000});
 assert.equal(await frame.locator('#symbol').inputValue(),'EURUSD');
 assert.equal(await frame.locator('#resolution').inputValue(),'5');
 await frame.locator('#symbol').selectOption('XAUUSD');
 await frame.locator('[data-resolution="1"]').click();
 frame=await ready(page);
 await frame.locator('#draw-select option').nth(1).waitFor({state:'attached'});
 assert.deepEqual(await page.evaluate(()=>window.fixtureRows()),savedDrawings);
 await root.getByRole('combobox',{name:'Saved indicators'}).selectOption(savedId);
 assert.equal(await root.getByRole('textbox',{name:'Pine Script source'}).inputValue(),privateSource);
 console.log('PASS actual provider transport fault injection and recovery; chart selection, private source and cloud drawing records preserved');
 await page.getByRole('button',{name:'Original Live Charts'}).click();assert.equal(await page.locator('iframe').count(),0);assert.ok(await page.locator('#original').isVisible());
 await page.locator('[data-page="advancedcharts"]').click();frame=await ready(page);
 await page.evaluate(()=>window.fixtureLogout());assert.equal(await page.locator('iframe').count(),0);
 await login(phone,A);let mobileFrame=await ready(phone);
 const mobileEditor=phone.getByRole('region',{name:'Private Pine scripts'});await mobileEditor.getByRole('combobox',{name:'Saved indicators'}).locator('option[value="'+savedId+'"]').waitFor({state:'attached'});await mobileEditor.getByRole('combobox',{name:'Saved indicators'}).selectOption(savedId);assert.equal(await mobileEditor.getByRole('textbox',{name:'Pine Script source'}).inputValue(),privateSource);
 await mobileEditor.getByRole('textbox',{name:'Indicator name'}).fill('Edited draft A');await mobileEditor.getByRole('button',{name:'Save Script'}).click();await mobileEditor.getByRole('status').filter({hasText:'Private script saved.'}).waitFor();
 phone.once('dialog',d=>d.accept());await mobileEditor.getByRole('button',{name:'Delete',exact:true}).click();await mobileEditor.getByRole('status').filter({hasText:'Deleted.'}).waitFor();
 assert.equal(await phone.evaluate(async()=> (await window.fixtureRows()).length),1);
 await mobileFrame.locator('#draw-undo').click();await waitDb(phone,async()=> (await window.fixtureRows()).length===0);
 await mobileFrame.locator('[data-drawing="horizontal"]').click();await mobileFrame.locator('#chart').click({position:{x:110,y:100}});
 await waitDb(phone,async()=> (await window.fixtureRows()).length===1);await mobileFrame.locator('.drawing-note').filter({hasText:/^Cloud saved$/}).waitFor();
 await phone.evaluate(()=>window.fixtureLogout());await login(phone,B);mobileFrame=await ready(phone);
 assert.deepEqual(await phone.evaluate(()=>window.fixtureRows()),[]);
 await mobileEditor.getByRole('button',{name:'Save Script'}).waitFor();assert.equal(await mobileEditor.getByRole('combobox',{name:'Saved indicators'}).locator('option').count(),1);
 await mobileEditor.getByRole('textbox',{name:'Indicator name'}).fill('Private draft B');
 await mobileEditor.getByRole('textbox',{name:'Pine Script source'}).fill('//@version=6\nindicator("Account B")\nplot(open)');
 await mobileEditor.getByRole('button',{name:'Save Script'}).click();await mobileEditor.getByRole('status').filter({hasText:'Private script saved.'}).waitFor();
 await mobileFrame.locator('[data-drawing="horizontal"]').click();await mobileFrame.locator('#chart').click({position:{x:110,y:110}});
 await waitDb(phone,async()=> (await window.fixtureRows()).length===1);
 const bDrawing=(await phone.evaluate(()=>window.fixtureRows()))[0];
 const aRows=await admin.from('psp_private_chart_drawings').select('drawings').eq('user_id',A.id).eq('symbol','XAUUSD').eq('resolution','1').single();
 assert.ifError(aRows.error);assert.equal(aRows.data.drawings.length,1);assert.notEqual(aRows.data.drawings[0].id,bDrawing.id);
 console.log('PASS both real isolated accounts independently create scripts and drawings without cross-account overwrite');

 const {data:privateRows,error:privateError}=await admin.from('psp_private_pine_scripts').select('id,source,enabled').eq('user_id',A.id);assert.ifError(privateError);assert.equal(privateRows.length,1);assert.equal(privateRows[0].id,duplicateId);assert.equal(privateRows[0].source,privateSource);assert.equal(privateRows[0].enabled,false);
 console.log('PASS storage-only actual authenticated desktop/mobile source save, duplicate, edit, delete, reload and cross-account isolation; no execution controls');
 const {data,error}=await admin.from('psp_private_chart_drawings').select('drawings').eq('user_id',A.id).eq('symbol','XAUUSD').eq('resolution','1').single();assert.ifError(error);assert.equal(data.drawings.length,1);
 console.log('PASS real Supabase authenticated dashboard mount functions, cross-device restore, navigation, logout and account isolation');
}finally{if(browser)await browser.close();server.close();for(const id of ids)await admin.auth.admin.deleteUser(id);}
