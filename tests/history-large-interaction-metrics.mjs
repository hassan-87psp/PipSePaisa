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
 for(const cap of [100000,250000,500000]){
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
  const navLatencies=[];for(const i of [firstIndex+50,lastIndex-50,firstIndex+Math.floor(cap/2),firstIndex+Math.floor(cap*.25),firstIndex+Math.floor(cap*.75),firstIndex+Math.floor(cap/2)])navLatencies.push(await select(i));
  const p=await canvas.boundingBox();assert.ok(p);
  // Record chart iframe cadence during real interaction. End explicitly after interactions.
  await f.locator('body').evaluate(()=>{const s={times:[],longTasks:[],active:true};window.__fixturePerf=s;let observer;try{observer=new PerformanceObserver(l=>s.longTasks.push(...l.getEntries().map(e=>e.duration)));observer.observe({type:'longtask'});}catch{}s.observer=observer;function tick(t){if(!s.active)return;s.times.push(t);requestAnimationFrame(tick);}requestAnimationFrame(tick);});
  const zoom=[],scroll=[],crosshair=[],transitions=[];
  const different=(a,b)=>a.first!==b.first||a.last!==b.last;
  for(let i=0;i<4;i++){
   let prev=await readRange(),t=performance.now();await page.mouse.move(p.x+p.width*.5,p.y+p.height*.5);await page.mouse.wheel(0,i%2?350:-350);await waitFor(readRange,v=>different(v,prev),'zoom range unchanged');zoom.push(Math.round(performance.now()-t));
   prev=await readRange();t=performance.now();await page.mouse.move(p.x+p.width*.2,p.y+p.height*.5);await page.mouse.down();await page.mouse.move(p.x+p.width*.8,p.y+p.height*.5,{steps:8});await page.mouse.up();await waitFor(readRange,v=>different(v,prev),'scroll range unchanged');scroll.push(Math.round(performance.now()-t));
   const old=await readout.getAttribute('data-time');t=performance.now();await page.mouse.move(p.x+p.width*.25,p.y+p.height*.45);await waitFor(()=>readout.getAttribute('data-time'),v=>v!==null&&v!==old,'crosshair candle unchanged');crosshair.push(Math.round(performance.now()-t));
  }
  if(cap!==100000){
   await select(firstIndex+Math.floor(cap/2));let old=Number((await readState()).windowStart);
   // Locate the existing rendered window edge via date navigation, then perform actual pan.
   let t=performance.now();for(let i=0;i<50;i++){await page.mouse.move(p.x+p.width*.1,p.y+p.height*.5);await page.mouse.down();await page.mouse.move(p.x+p.width*.9,p.y+p.height*.5,{steps:5});await page.mouse.up();await page.waitForTimeout(20);if(Number((await readState()).windowStart)<old){transitions.push(Math.round(performance.now()-t));break;}}
   assert.ok(transitions.length,'actual historical window did not transition');
  }
  const timing=await f.locator('body').evaluate(()=>{const s=window.__fixturePerf;s.active=false;s.observer?.disconnect();delete window.__fixturePerf;return {times:s.times,longTasks:s.longTasks};});
  const deltas=timing.times.slice(1).map((t,i)=>t-timing.times[i]);assert.ok(deltas.length>=10);
  const navigated=await heap();await f.locator('#local-import-toggle').click();assert.equal(await f.locator('#local-chart canvas').count(),0);assert.equal(await f.locator('#local-files').evaluate(e=>e.files.length),0);const closed=await heap();assert.deepEqual(errors,[]);assert.deepEqual(uploads,[]);
  console.log('LARGE_INTERACTION_METRICS',JSON.stringify({accessible:cap,loadedSeriesRows:cap===100000?100000:12000,visibleViewport:'variable',frameSamples:deltas.length,rafFps:1000/(deltas.reduce((a,b)=>a+b,0)/deltas.length),frameP50:percentile(deltas,.5),frameP95:percentile(deltas,.95),frameMax:Math.max(...deltas),longTasks:timing.longTasks.length,longTaskMax:timing.longTasks.length?Math.max(...timing.longTasks):0,zoomMs:zoom,scrollMs:scroll,crosshairMs:crosshair,windowTransitionElapsedMs:transitions,navigationMs:navLatencies,heapBefore:before,heapLoaded:loaded,heapNavigated:navigated,heapAfterDispose:closed,heapScope:'top-level CDP target, after GC, not total browser memory',uploads:0,source:'synthetic representative performance only'}));
  await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
