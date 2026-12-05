// Disposable browser integration fixture; no production credentials, no customer code.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {build} from 'esbuild';
import {createServer} from 'node:http';
const source=`
import {mountPrivateChartSession} from './private-chart-session.mjs';
import {createPineChart} from './chart-adapter.mjs';
const candles=Array.from({length:30},(_,i)=>({openTime:1704067200000+i*60000,closeTime:1704067259999+i*60000,open:100+i,high:102+i,low:99+i,close:101+i,volume:100}));
const db={psp_private_pine_scripts:[],psp_private_chart_drawings:[]};let uid='A',nextId=0,authFn=null,session,chart;
function query(table){
 let action='select',value,filters=[];
 const q={select(){return q},eq(k,v){filters.push([k,v]);return q},order(){return q},limit(){return q},
 insert(v){action='insert';value=v;return q},update(v){action='update';value=v;return q},delete(){action='delete';return q},upsert(v){action='upsert';value=v;return q},
 async single(){const r=await run();return {data:r.data?.[0]||null,error:r.error}},
 async maybeSingle(){return q.single()},
 then(resolve,reject){return run().then(resolve,reject)}};
 async function run(){
  let rows=db[table],matched=rows.filter(r=>r.user_id===uid&&filters.every(([k,v])=>r[k]===v));
  if(action==='insert'){if(value.user_id!==uid)throw Error('fixture owner mismatch');const row={id:'id-'+(++nextId),...value};rows.push(row);matched=[row];}
  if(action==='update')matched.forEach(r=>Object.assign(r,value));
  if(action==='delete')db[table]=rows.filter(r=>!matched.includes(r));
  if(action==='upsert'){if(value.user_id!==uid)throw Error('fixture owner mismatch');db[table]=rows.filter(r=>r.user_id!==uid||r.symbol!==value.symbol||r.resolution!==value.resolution);db[table].push(structuredClone(value));matched=[value];}
  return {data:structuredClone(matched),error:null};
 }
 return q;
}
const client={auth:{getUser:async()=>({data:{user:uid?{id:uid}:null}}),onAuthStateChange(fn){authFn=fn;return {data:{subscription:{unsubscribe(){authFn=null}}}}}},from:query};
window.mount=async()=>{
 chart=createPineChart(document.getElementById('chart'));
 const controller={open:async()=>chart.setCandles(candles),candles:()=>candles,dispose(){}};
 // The runtime is a trusted deterministic test double; PineTS execution is separately tested.
 const runtime={async run({source,candles}){if(!source.includes('plot('))throw Error('unsupported fixture');return [{title:'Fixture',points:candles.map(c=>({time:c.openTime/1000,value:c.close}))}]},dispose(){}};
 session=await mountPrivateChartSession({approval:{license:true,runtimeIsolation:true,databaseIsolation:true,dataPermission:true},client,runtime,chart,controller,chartRoot:document.getElementById('chart'),drawingToolbar:document.getElementById('draw'),editorRoot:document.getElementById('editor')});
 await session.open('XAUUSD','1');
};
window.layers=()=>chart.layerCount();window.switchAccount=async next=>{uid=next;authFn?.('SIGNED_IN',{user:{id:uid}});await window.mount()};window.remount=async()=>{await session.flushDrawings();session.dispose();await window.mount()};
window.saved=()=>db.psp_private_pine_scripts.map(({user_id,name,enabled,display_settings})=>({user_id,name,enabled,display_settings}));
`;
const bundle=await build({stdin:{contents:source,resolveDir:process.cwd()},bundle:true,write:false,format:'iife',platform:'browser'});
const server=createServer((req,res)=>{if(req.url==='/bundle.js'){res.setHeader('Content-Type','application/javascript');return res.end(bundle.outputFiles[0].text)}res.setHeader('Content-Type','text/html');res.end('<!doctype html><html><body><div id="draw"></div><div id="chart" style="width:100%;height:500px"></div><div id="editor"></div><script src="/bundle.js"></script></body></html>')});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:1440,height:1000}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+server.address().port);await page.evaluate(()=>window.mount());
 await page.getByRole('textbox',{name:'Indicator name'}).fill('Owner A');
 await page.getByText('Advanced settings',{exact:true}).click();
 await page.getByLabel('Indicator line color').fill('#2468ac');
 await page.getByLabel('Indicator line width').selectOption('4');
 const codeEditor=page.getByRole('textbox',{name:'Pine Script source'}),originalSource=await codeEditor.inputValue();
 await codeEditor.fill(originalSource+'\n// fixture edit');
 await page.getByRole('button',{name:'Undo edit',exact:true}).click();assert.equal(await codeEditor.inputValue(),originalSource);
 await page.getByRole('button',{name:'Redo edit',exact:true}).click();assert.ok((await codeEditor.inputValue()).endsWith('// fixture edit'));
 await page.locator('.pine-token-comment').filter({hasText:'fixture edit'}).waitFor({state:'attached'});
 await page.getByRole('button',{name:'Undo edit',exact:true}).click();
 await page.getByRole('button',{name:'Validate',exact:true}).click();
 await page.getByRole('status').filter({hasText:'Validation passed.'}).waitFor();assert.equal(await page.evaluate(()=>window.layers()),0);
 await page.getByRole('button',{name:'Add to Chart',exact:true}).click();
 await page.waitForFunction(()=>window.layers()===1);
 assert.equal((await page.evaluate(()=>window.saved()))[0].enabled,true);
 assert.deepEqual((await page.evaluate(()=>window.saved()))[0].display_settings,{lineColor:'#2468ac',lineWidth:4});
 await page.getByRole('button',{name:'Create New',exact:true}).click();await page.getByRole('textbox',{name:'Indicator name'}).fill('Owner A second');await page.getByRole('button',{name:'Add to Chart',exact:true}).click();await page.waitForFunction(()=>window.layers()===2);
 await page.evaluate(()=>window.remount());await page.waitForFunction(()=>window.layers()===2);
 assert.equal(await page.getByRole('combobox',{name:'Saved indicators'}).locator('option').count(),3);
 await page.evaluate(()=>window.switchAccount('B'));assert.equal(await page.evaluate(()=>window.layers()),0);
 assert.equal(await page.getByRole('combobox',{name:'Saved indicators'}).locator('option').count(),1);
 await page.evaluate(()=>window.switchAccount('A'));await page.waitForFunction(()=>window.layers()===2);
 await page.getByRole('combobox',{name:'Saved indicators'}).selectOption({label:'Owner A'});
 assert.equal(await page.getByLabel('Indicator line color').inputValue(),'#2468ac');assert.equal(await page.getByLabel('Indicator line width').inputValue(),'4');
 await page.getByRole('textbox',{name:'Pine Script source'}).fill('//@version=6\nindicator("Invalid edit",overlay=true)');
 await page.getByRole('button',{name:'Add to Chart',exact:true}).click();
 await page.getByRole('status').filter({hasText:'unsupported fixture'}).waitFor();
 assert.equal(await page.evaluate(()=>window.layers()),2);
 assert.equal((await page.evaluate(()=>window.saved())).find(r=>r.name==='Owner A').enabled,true);
 await page.getByRole('button',{name:'Hide',exact:true}).click();await page.waitForFunction(()=>window.layers()===1);
 await page.evaluate(()=>window.remount());assert.equal(await page.evaluate(()=>window.layers()),1);
 for(const width of [1440,768,390]){
  await page.setViewportSize({width,height:844});
  const sizes=await page.locator('.psp-pine-editor').evaluate(el=>({width:el.clientWidth,scroll:el.scrollWidth}));assert.ok(sizes.scroll<=sizes.width+2,'Editor horizontal overflow at '+width);
  await page.getByRole('button',{name:'Pine Editor',exact:true}).click();assert.equal(await page.getByRole('textbox',{name:'Pine Script source'}).isVisible(),false);
  await page.getByRole('button',{name:'Pine Editor',exact:true}).click();assert.equal(await page.getByRole('textbox',{name:'Pine Script source'}).isVisible(),true);
 }
 assert.deepEqual(errors,[]);console.log('PASS private editor save/add/restore/hide and two-account browser lifecycle (fixture only)');
}finally{if(browser)await browser.close();server.close();}
