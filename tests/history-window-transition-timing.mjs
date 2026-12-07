import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
const base=Date.UTC(2020,0,1)/1000;
const row=i=>{const o=1000+(i%1000)/10;return [base+i*60,o,o+2,o-1,o+1];};
const buffers=Array.from({length:5},(_,k)=>({name:'SYNTHETIC-capacity-'+k+'.json.gz',mimeType:'application/gzip',buffer:gzipSync(JSON.stringify(Array.from({length:100000},(_,i)=>row(k*100000+i))))}));
const assets=new Map([['gold-history.html','text/html'],['gold-history.css','text/css'],['gold-history-view.js','application/javascript'],['local-gold-history.js','application/javascript']]);
const server=createServer((req,res)=>{const path=new URL(req.url,'http://127.0.0.1').pathname;if(path==='/fixture'){res.writeHead(200,{'content-type':'text/html'});res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><iframe sandbox="allow-scripts" title="history" src="/advancedcharts/gold-history.html#synthetic-capacity-1234567890" style="width:98vw;height:90vh;border:0"></iframe>');return;}const n=path.split('/').at(-1);if(path!=='/advancedcharts/'+n||!assets.has(n)||req.method!=='GET'){res.writeHead(404);res.end();return;}res.writeHead(200,{'content-type':assets.get(n)+'; charset=utf-8','cache-control':'no-store'});res.end(readFileSync('advancedcharts/'+n));});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const browser=await chromium.launch({headless:true});
import os from 'node:os';
const percentile=(a,p)=>a.length?[...a].sort((x,y)=>x-y)[Math.min(a.length-1,Math.ceil(a.length*p)-1)]:null;
console.log('PERF_ENV',JSON.stringify({cpu:os.cpus()[0]?.model,logicalCpus:os.cpus().length,memoryBytes:os.totalmem(),platform:os.platform(),browser:browser.version(),scope:'synthetic representative interaction fixtures, previously accepted genuine capacity separate'}));
try{
 for(const cap of [250000,500000]){
  const files=Math.ceil(cap/100000),firstIndex=files*100000-cap,lastIndex=files*100000-1;
  const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
  const errors=[],uploads=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD','OPTIONS'].includes(r.method()))uploads.push(r.method());});
  await page.goto('http://127.0.0.1:'+server.address().port+'/fixture',{waitUntil:'load',timeout:60000});
  const f=page.frameLocator('iframe[title="history"]'),status=f.locator('#local-status'),nav=f.locator('#local-date-status'),range=f.locator('#local-visible-range'),readout=f.locator('#local-ohlc-readout'),canvas=f.locator('#local-chart canvas').first();
  await f.locator('#local-history-capacity').waitFor({state:'attached'});
  const cdp=await page.context().newCDPSession(page),heap=async()=>{await cdp.send('HeapProfiler.collectGarbage');return(await cdp.send('Runtime.getHeapUsage')).usedSize;};
  const before=await heap();
  await f.locator('#local-import-toggle').click();await f.locator('#local-history-capacity').selectOption(String(cap));await f.locator('#local-timeframe').selectOption('1');await f.locator('#local-files').setInputFiles(buffers.slice(0,files));await f.locator('#local-confirm').check();
  await f.locator('#local-load').click();await status.filter({hasText:new RegExp(cap.toLocaleString('en-US')+(cap===100000?' displayed':' accessible'))}).waitFor({timeout:90000});await canvas.waitFor({state:'visible'});
  const loaded=await heap(),readState=()=>status.evaluate(e=>({...e.dataset})),readRange=()=>range.evaluate(e=>({...e.dataset}));
  const waitFor=async(read,predicate,label)=>{for(let j=0;j<100;j++){const v=await read();if(predicate(v))return v;await page.waitForTimeout(15);}assert.fail(label);};
  const select=async i=>{const t=row(i)[0],started=performance.now();await f.locator('#local-go-date').fill(new Date(t*1000).toISOString().slice(0,16));await f.locator('#local-date-go').click();await waitFor(readRange,v=>Number(v.first)<=t&&Number(v.last)>=t,'date not visible');await waitFor(()=>readout.getAttribute('data-time'),v=>Number(v)===t,'selected candle readout not updated');return Math.round(performance.now()-started);};
  await select(firstIndex+Math.floor(cap/2));const p=await canvas.boundingBox();assert.ok(p);const old=Number((await readState()).windowStart);
  let t=performance.now(),drags=0;for(let i=0;i<50;i++){await page.mouse.move(p.x+p.width*.1,p.y+p.height*.5);await page.mouse.down();await page.mouse.move(p.x+p.width*.9,p.y+p.height*.5,{steps:5});await page.mouse.up();await page.waitForTimeout(20);drags++;if(Number((await readState()).windowStart)<old)break;}
  const result=await readState();assert.ok(Number(result.windowStart)<old,'actual historical window did not transition');assert.ok(result.windowTiming,'missing actual transition timing');const timing=JSON.parse(result.windowTiming);for(const k of ['scheduleMs','prepareMs','chartUpdateMs','restoreMs','totalMs'])assert.ok(Number.isFinite(timing[k])&&timing[k]>=0);
  console.log('WINDOW_TRANSITION_BREAKDOWN',JSON.stringify({cap,panToTransitionMs:Math.round(performance.now()-t),drags,...timing}));
  // Actual date/crosshair selection remains functional after window transition.
  await select(firstIndex+Math.floor(cap*.25));await select(firstIndex+Math.floor(cap*.75));await f.locator('#local-import-toggle').click();assert.equal(await f.locator('#local-chart canvas').count(),0);assert.deepEqual(errors,[]);assert.deepEqual(uploads,[]);await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
