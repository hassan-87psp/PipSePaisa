// Real opaque iframe + real chart interaction; in-memory account fixture, no production writes.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const parent=`
import {prepareDrawingFrame} from '/development/pine-workspace/drawing-frame-bridge.mjs';
let uid='A',bridge,frame;const db=new Map();
const client={auth:{getUser:async()=>({data:{user:{id:uid}}})},from(table){
 if(table!=='psp_private_chart_drawings')throw Error('Unexpected table');
 const filters={};return {select(){return this},eq(k,v){filters[k]=v;return this},async maybeSingle(){return {data:db.get([filters.user_id,filters.symbol,filters.resolution].join('/'))||null}},async upsert(row){if(row.user_id!==uid)throw Error('owner mismatch');db.set([row.user_id,row.symbol,row.resolution].join('/'),structuredClone(row));return {error:null}}};
}};
window.mount=(next='A')=>{
 bridge?.dispose();frame?.remove();uid=next;frame=document.createElement('iframe');frame.setAttribute('sandbox','allow-scripts');frame.style.cssText='width:100%;height:700px';frame.src='about:blank';document.body.append(frame);
 const owner=uid;bridge=prepareDrawingFrame({frame,client,owner,sourceUrl:'/advanced-chart-preview/',isCurrent:()=>uid===owner&&frame.isConnected});frame.src=bridge.url;
};
window.saved=(owner,symbol='XAUUSD',resolution='1')=>db.get([owner,symbol,resolution].join('/'))?.drawings||[];
window.mount();
`;
const server=createServer(async(req,res)=>{
 try{
 const path=new URL(req.url,'http://localhost').pathname;
 res.setHeader('Access-Control-Allow-Origin','*');
 if(path==='/'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><html><body><script type="module" src="/fixture.js"></script></body></html>');}
 if(path==='/fixture.js'){res.setHeader('Content-Type','application/javascript');return res.end(parent);}
 if(path==='/advanced-chart-preview/'){res.setHeader('Content-Type','text/html');return res.end(await readFile('../../advanced-chart-preview/index.html'));}
 if(['/advanced-chart-preview/preview.js','/advanced-chart-preview/drawing-client.js','/advanced-chart-preview/biquote-core.js','/advanced-chart-preview/chart-core.js'].includes(path)){res.setHeader('Content-Type','application/javascript');return res.end(await readFile('../..'+path));}
 if(/^\/development\/pine-workspace\/[a-z-]+\.mjs$/.test(path)){res.setHeader('Content-Type','application/javascript');return res.end(await readFile('.'+path.slice('/development/pine-workspace'.length)));}
 res.statusCode=404;res.end();
 }catch(e){res.statusCode=500;res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try{
 browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(['warning','error'].includes(m.type()))console.log('Browser diagnostic:',m.text());});page.on('requestfailed',r=>console.log('Request failed:',new URL(r.url()).pathname,r.failure()?.errorText));
 await page.goto('http://127.0.0.1:'+server.address().port);
 const frame=page.frameLocator('iframe');
 async function ready(){try{await frame.locator('.drawing-note').filter({hasText:/^Cloud saved$/}).waitFor({timeout:30000});await frame.locator('#price').filter({hasText:/[0-9]/}).waitFor({timeout:30000});await frame.locator('#history-status[data-state="available"]').waitFor({state:'attached',timeout:30000});}catch(e){console.log('Drawing state:',await frame.locator('.drawing-note').textContent().catch(()=>null),'Chart status:',await frame.locator('#status').textContent().catch(()=>null),'Page errors:',errors);throw e;}}
 await ready();
 await frame.locator('[data-drawing="horizontal"]').click();
 await frame.locator('[data-drawing="horizontal"][aria-pressed="true"]').waitFor();
 await frame.locator('#chart').click({position:{x:160,y:100}});
 await page.waitForFunction(()=>window.saved('A').length===1);
 await frame.locator('.drawing-note').filter({hasText:/^Cloud saved$/}).waitFor();
 const original=await page.evaluate(()=>window.saved('A')[0]);
 await frame.locator('#draw-select').selectOption(original.id);
 await frame.locator('#draw-color').fill('#2468ac');await page.waitForFunction(()=>window.saved('A')[0]?.color==='#2468ac');
 await frame.locator('#draw-edit').click();await frame.locator('#chart').click({position:{x:190,y:150}});
 await page.waitForFunction(p=>window.saved('A')[0]?.points[0].price!==p,original.points[0].price);
 assert.equal((await page.evaluate(()=>window.saved('A')))[0].id,original.id);
 await frame.locator('.drawing-note').filter({hasText:/^Cloud saved$/}).waitFor();
 await page.evaluate(()=>window.mount('A'));await ready();
 await frame.locator('#draw-select').selectOption(original.id);
 await frame.locator('#draw-delete').click();
 await page.waitForFunction(()=>window.saved('A').length===0);
 await frame.locator('[data-drawing="horizontal"]').click();
 await frame.locator('[data-drawing="horizontal"][aria-pressed="true"]').waitFor();
 await frame.locator('#chart').click({position:{x:180,y:120}});
 await page.waitForFunction(()=>window.saved('A').length===1);
 await frame.locator('.drawing-note').filter({hasText:/^Cloud saved$/}).waitFor();
 await page.evaluate(()=>window.mount('B'));await ready();
 await frame.locator('#draw-undo').click();
 await frame.locator('.drawing-note').filter({hasText:/^Cloud saved$/}).waitFor();
 assert.equal(await page.evaluate(()=>window.saved('A').length),1);assert.equal(await page.evaluate(()=>window.saved('B').length),0);
 assert.deepEqual(errors,[]);
 console.log('PASS real sandbox iframe drawing save, remount restore, undo and account isolation (fixture store)');
}finally{if(browser)await browser.close();server.close();}
