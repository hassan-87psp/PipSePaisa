// Explicit opt-in, interactive browser acceptance on the actual production website.
// Run only with two dedicated authorized test accounts. No service role, password capture,
// session export, account creation, customer account impersonation or fixture database.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createInterface} from 'node:readline/promises';
import {chromium} from 'playwright';
if(process.env.PSP_PRODUCTION_ACCEPTANCE!=='1')throw Error('Set PSP_PRODUCTION_ACCEPTANCE=1 only for two authorized dedicated test accounts');
const site='https://www.pipsepaisa.com',tag='PSP-acceptance-'+randomUUID().slice(0,12),source='//@version=6\nindicator("'+tag+'",overlay=true)\nplot(ta.sma(close,3))';
const rl=createInterface({input:process.stdin,output:process.stdout});
const browser=await chromium.launch({headless:false});
const contexts=[];let originalId,copyId;
async function session(label,width,height){
 const ctx=await browser.newContext({viewport:{width,height}});contexts.push(ctx);const page=await ctx.newPage();
 await page.goto(site+'/advancedcharts',{waitUntil:'domcontentloaded'});
 await rl.question('Sign in with dedicated test account '+label+' in this browser, open Advanced Charts, then press Enter. Do not enter credentials here: ');
 await page.getByRole('region',{name:'Private Pine scripts'}).getByRole('button',{name:'Save Script'}).waitFor({timeout:30000});return page;
}
const editor=p=>p.getByRole('region',{name:'Private Pine scripts'});
const picker=p=>editor(p).getByRole('combobox',{name:'Saved indicators'});
async function waitSaved(p,id){await picker(p).locator('option[value="'+id+'"]').waitFor({state:'attached',timeout:30000});await picker(p).selectOption(id);}
async function remove(p,id){if(!id)return;await waitSaved(p,id);p.once('dialog',d=>d.accept());await editor(p).getByRole('button',{name:'Delete',exact:true}).click();await editor(p).getByRole('status').filter({hasText:'Deleted.'}).waitFor();}
let a,phone,b,bScriptId,aDrawingId,bDrawingId;
const owner=async page=>{const id=await page.evaluate(async()=>{const {data,error}=await window.sb.auth.getUser();return error?null:data.user?.id;});assert.ok(id,'Authenticated account identity required');return id;};
const chartFrame=page=>page.frameLocator('iframe[title="Advanced Charts live market preview"]');
async function readyDrawing(page){const frame=chartFrame(page);await frame.locator('.drawing-note').filter({hasText:/^Cloud saved$/}).waitFor({timeout:45000});await frame.locator('#history-status[data-state="available"]').waitFor({state:'attached',timeout:45000});return frame;}
async function deleteDrawing(page,id){if(!page||!id)return;const frame=await readyDrawing(page),option=frame.locator('#draw-select option[value="'+id+'"]');if(await option.count()){await frame.locator('#draw-select').selectOption(id);await frame.locator('#draw-delete').click();await option.waitFor({state:'detached'});await frame.locator('.drawing-note').filter({hasText:/^Cloud saved$/}).waitFor();}}
async function denied(page,target){const result=await page.evaluate(async({uid,scriptId})=>{const sb=window.sb,checks=[];for(const table of ['psp_private_pine_scripts','psp_private_chart_drawings']){const script=table.endsWith('scripts');for(const operation of ['read','update','delete']){const base=sb.from(table);let q=operation==='read'?base.select(script?'id':'user_id'):operation==='update'?base.update(script?{name:'Unauthorized acceptance mutation'}:{drawings:[]}):base.delete();q=q.eq('user_id',uid);q=script?q.eq('id',scriptId):q.eq('symbol','XAUUSD').eq('resolution','1');if(operation!=='read')q=q.select(script?'id':'user_id');const {data,error}=await q;checks.push(error?error.code==='42501':Array.isArray(data)&&data.length===0);}}return checks;},target);assert.ok(result.length===6&&result.every(Boolean),'Cross-account read/update/delete must be denied');}
try{
 a=await session('A',1440,900);
 const ownerA=await owner(a);
 const root=editor(a);await root.getByRole('button',{name:'Create New'}).click();
 await root.getByRole('textbox',{name:'Indicator name'}).fill(tag);await root.getByRole('textbox',{name:'Pine Script source'}).fill(source);
 await root.getByRole('button',{name:'Save Script'}).click();await root.getByRole('status').filter({hasText:'Private script saved.'}).waitFor();
 originalId=await picker(a).inputValue();assert.ok(originalId);
 await root.getByRole('button',{name:'Duplicate',exact:true}).click();await root.getByRole('status').filter({hasText:'Private script duplicated.'}).waitFor();copyId=await picker(a).inputValue();assert.notEqual(copyId,originalId);
 await a.reload();await waitSaved(a,originalId);assert.equal(await editor(a).getByRole('textbox',{name:'Pine Script source'}).inputValue(),source);
 phone=await session('A again on the separate mobile session',390,844);assert.equal(await owner(phone),ownerA);await waitSaved(phone,originalId);assert.equal(await editor(phone).getByRole('textbox',{name:'Pine Script source'}).inputValue(),source);
 await editor(phone).getByRole('textbox',{name:'Indicator name'}).fill(tag+' edited');
 await editor(phone).getByRole('button',{name:'Save Script'}).click();await editor(phone).getByRole('status').filter({hasText:'Private script saved.'}).waitFor();
 b=await session('B (different account)',1440,900);const ownerB=await owner(b);assert.notEqual(ownerB,ownerA);
 assert.equal(await picker(b).locator('option[value="'+originalId+'"]').count(),0);
 assert.equal(await picker(b).locator('option[value="'+copyId+'"]').count(),0);
 const frame=a.frameLocator('iframe[title="Advanced Charts live market preview"]');
 await frame.locator('.drawing-note').filter({hasText:/^Cloud saved$/}).waitFor({timeout:45000});
 await frame.locator('#history-status[data-state="available"]').waitFor({state:'attached',timeout:45000});
 // Select a unique drawing ID by difference, not by deleting existing drawings.
 const before=await frame.locator('#draw-select option').evaluateAll(opts=>opts.map(o=>o.value));assert.equal(before.filter(Boolean).length,0,'Dedicated A XAUUSD M1 drawing context must be empty before cross-account mutation testing');
 const bFrame=await readyDrawing(b);assert.equal(await bFrame.locator('#draw-select option').count(),1,'Dedicated B XAUUSD M1 drawing context must be empty');
 await frame.locator('[data-drawing="horizontal"]').click();await frame.locator('#chart').click({position:{x:160,y:100}});
 await frame.locator('.drawing-note').filter({hasText:/^Cloud saved$/}).waitFor();
 const after=await frame.locator('#draw-select option').evaluateAll(opts=>opts.map(o=>o.value));const id=after.find(x=>x&&!before.includes(x));assert.ok(id,'New drawing was not saved');aDrawingId=id;
 await frame.locator('#draw-select').selectOption(id);await frame.locator('#draw-color').fill('#2468ac');
 await frame.locator('#draw-edit').click();await frame.locator('#chart').click({position:{x:190,y:150}});await frame.locator('.drawing-note').filter({hasText:/^Cloud saved$/}).waitFor();
 await a.reload();const restored=a.frameLocator('iframe[title="Advanced Charts live market preview"]');await restored.locator('.drawing-note').filter({hasText:/^Cloud saved$/}).waitFor({timeout:45000});await restored.locator('#draw-select').selectOption(id);

 await denied(b,{uid:ownerA,scriptId:originalId});
 assert.equal(await bFrame.locator('#draw-select option[value="'+id+'"]').count(),0);
 const bRoot=editor(b);await bRoot.getByRole('button',{name:'Create New'}).click();
 await bRoot.getByRole('textbox',{name:'Indicator name'}).fill(tag+' B');await bRoot.getByRole('textbox',{name:'Pine Script source'}).fill(source+'\n// Account B');
 await bRoot.getByRole('button',{name:'Save Script'}).click();await bRoot.getByRole('status').filter({hasText:'Private script saved.'}).waitFor();bScriptId=await picker(b).inputValue();assert.ok(bScriptId&&bScriptId!==originalId);
 await bFrame.locator('[data-drawing="horizontal"]').click();await bFrame.locator('#chart').click({position:{x:160,y:110}});
 await bFrame.locator('#draw-select option').nth(1).waitFor({state:'attached'});await bFrame.locator('.drawing-note').filter({hasText:/^Cloud saved$/}).waitFor();
 bDrawingId=await bFrame.locator('#draw-select option').nth(1).getAttribute('value');assert.ok(bDrawingId&&bDrawingId!==aDrawingId);
 await denied(a,{uid:ownerB,scriptId:bScriptId});
 assert.equal(await picker(a).locator('option[value="'+bScriptId+'"]').count(),0);
 assert.equal(await restored.locator('#draw-select option[value="'+bDrawingId+'"]').count(),0);
 // Actual sign-out and re-login via the normal UI in the original browser context.
 await a.evaluate(async()=>{const result=await window.sb.auth.signOut({scope:'local'});if(result.error)throw Error('Sign out failed');});
 await a.goto(site+'/advancedcharts',{waitUntil:'domcontentloaded'});
 await rl.question('Sign in again with dedicated account A in the same browser, then press Enter: ');
 await waitSaved(a,originalId);assert.equal(await owner(a),ownerA);
 assert.equal(await editor(a).getByRole('textbox',{name:'Pine Script source'}).inputValue(),source);
 const relogged=await readyDrawing(a);await relogged.locator('#draw-select option[value="'+id+'"]').waitFor({state:'attached'});
 await deleteDrawing(a,aDrawingId);aDrawingId=null;await deleteDrawing(b,bDrawingId);bDrawingId=null;
 await remove(b,bScriptId);bScriptId=null;
 console.log('PASS actual independent two-account creation, denied reads/edits/deletes and persistent logout/login restoration');

 await remove(phone,originalId);originalId=null;await remove(phone,copyId);copyId=null;
 console.log('PASS actual production authenticated source CRUD, independent mobile restoration, two-account visibility, drawing edit/delete and reload. Execution not enabled or tested.');
}finally{
 for(const [page,id] of [[a,aDrawingId],[b,bDrawingId]])if(page&&id)try{await deleteDrawing(page,id);}catch{console.error('Review dedicated test account for remaining synthetic drawing '+tag);}
 if(b&&bScriptId)try{await remove(b,bScriptId);}catch{console.error('Review dedicated test account for remaining synthetic script '+tag);}
 if(phone||a){const page=phone||a;for(const id of [originalId,copyId])if(id)try{await remove(page,id);}catch{console.error('Review dedicated test account for remaining acceptance script '+tag);}}
 for(const ctx of contexts)await ctx.close();await browser.close();rl.close();
}
