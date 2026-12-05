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
let a,phone,b;
try{
 a=await session('A',1440,900);
 const root=editor(a);await root.getByRole('button',{name:'Create New'}).click();
 await root.getByRole('textbox',{name:'Indicator name'}).fill(tag);await root.getByRole('textbox',{name:'Pine Script source'}).fill(source);
 await root.getByRole('button',{name:'Save Script'}).click();await root.getByRole('status').filter({hasText:'Private script saved.'}).waitFor();
 originalId=await picker(a).inputValue();assert.ok(originalId);
 await root.getByRole('button',{name:'Duplicate',exact:true}).click();await root.getByRole('status').filter({hasText:'Private script duplicated.'}).waitFor();copyId=await picker(a).inputValue();assert.notEqual(copyId,originalId);
 await a.reload();await waitSaved(a,originalId);assert.equal(await editor(a).getByRole('textbox',{name:'Pine Script source'}).inputValue(),source);
 phone=await session('A again on the separate mobile session',390,844);await waitSaved(phone,originalId);assert.equal(await editor(phone).getByRole('textbox',{name:'Pine Script source'}).inputValue(),source);
 await editor(phone).getByRole('textbox',{name:'Indicator name'}).fill(tag+' edited');
 await editor(phone).getByRole('button',{name:'Save Script'}).click();await editor(phone).getByRole('status').filter({hasText:'Private script saved.'}).waitFor();
 b=await session('B (different account)',1440,900);
 assert.equal(await picker(b).locator('option[value="'+originalId+'"]').count(),0);
 assert.equal(await picker(b).locator('option[value="'+copyId+'"]').count(),0);
 const frame=a.frameLocator('iframe[title="Advanced Charts live market preview"]');
 await frame.locator('.drawing-note').filter({hasText:/^Cloud saved$/}).waitFor({timeout:45000});
 await frame.locator('#history-status[data-state="available"]').waitFor({state:'attached',timeout:45000});
 // Select a unique drawing ID by difference, not by deleting existing drawings.
 const before=await frame.locator('#draw-select option').evaluateAll(opts=>opts.map(o=>o.value));
 await frame.locator('[data-drawing="horizontal"]').click();await frame.locator('#chart').click({position:{x:160,y:100}});
 await frame.locator('.drawing-note').filter({hasText:/^Cloud saved$/}).waitFor();
 const after=await frame.locator('#draw-select option').evaluateAll(opts=>opts.map(o=>o.value));const id=after.find(x=>x&&!before.includes(x));assert.ok(id,'New drawing was not saved');
 await frame.locator('#draw-select').selectOption(id);await frame.locator('#draw-color').fill('#2468ac');
 await frame.locator('#draw-edit').click();await frame.locator('#chart').click({position:{x:190,y:150}});await frame.locator('.drawing-note').filter({hasText:/^Cloud saved$/}).waitFor();
 await a.reload();const restored=a.frameLocator('iframe[title="Advanced Charts live market preview"]');await restored.locator('.drawing-note').filter({hasText:/^Cloud saved$/}).waitFor({timeout:45000});await restored.locator('#draw-select').selectOption(id);
 await restored.locator('#draw-delete').click();await restored.locator('.drawing-note').filter({hasText:/^Cloud saved$/}).waitFor();assert.equal(await restored.locator('#draw-select option[value="'+id+'"]').count(),0);
 await remove(phone,originalId);originalId=null;await remove(phone,copyId);copyId=null;
 console.log('PASS actual production authenticated source CRUD, independent mobile restoration, two-account visibility, drawing edit/delete and reload. Execution not enabled or tested.');
}finally{
 if(phone||a){const page=phone||a;for(const id of [originalId,copyId])if(id)try{await remove(page,id);}catch{console.error('Review dedicated test account for remaining acceptance script '+tag);}}
 for(const ctx of contexts)await ctx.close();await browser.close();rl.close();
}
