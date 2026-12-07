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
try{
 for(const config of [{cap:250000,files:3,width:1440,height:900,mobile:false},{cap:500000,files:5,width:1440,height:900,mobile:false},{cap:250000,files:3,width:390,height:844,mobile:true}]){
  const page=await browser.newPage({viewport:{width:config.width,height:config.height},isMobile:config.mobile,hasTouch:config.mobile,deviceScaleFactor:1});
  const errors=[],uploads=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD','OPTIONS'].includes(r.method()))uploads.push(r.method());});
  await page.goto('http://127.0.0.1:'+server.address().port+'/fixture',{waitUntil:'load',timeout:60000});
  const f=page.frameLocator('iframe[title="history"]'),status=f.locator('#local-status'),nav=f.locator('#local-date-status'),range=f.locator('#local-visible-range'),readout=f.locator('#local-ohlc-readout'),canvas=f.locator('#local-chart canvas').first();
  await f.locator('#local-history-capacity').waitFor({state:'attached'});
  const cdp=await page.context().newCDPSession(page),heap=async()=>{await cdp.send('HeapProfiler.collectGarbage');return(await cdp.send('Runtime.getHeapUsage')).usedSize;};
  const before=await heap(),limit=config.mobile?6000:12000,firstIndex=config.files*100000-config.cap,lastIndex=config.files*100000-1;
  const readState=()=>status.evaluate(e=>({...e.dataset}));
  async function open(){await f.locator('#local-import-toggle').click();await f.locator('#local-history-capacity').selectOption(String(config.cap));await f.locator('#local-timeframe').selectOption('1');await f.locator('#local-files').setInputFiles(buffers.slice(0,config.files));await f.locator('#local-confirm').check();const t=performance.now();await f.locator('#local-load').click();await status.filter({hasText:new RegExp(config.cap.toLocaleString('en-US')+' accessible')}).waitFor({timeout:90000});await canvas.waitFor({state:'visible'});const s=await readState();assert.equal(Number(s.accessibleCount),config.cap);assert.equal(Number(s.windowCount),limit);return Math.round(performance.now()-t);}
  async function visible(t){let s;for(let i=0;i<60;i++){s=await range.evaluate(e=>({...e.dataset}));if(Number(s.first)<=t&&Number(s.last)>=t)return s;await page.waitForTimeout(50);}assert.fail('Target outside actual viewport '+JSON.stringify(s));}
  async function target(i,button){if(button)await f.locator(button).click();else{await f.locator('#local-go-date').fill(new Date(row(i)[0]*1000).toISOString().slice(0,16));await f.locator('#local-date-go').click();}const expected=row(i);await visible(expected[0]);let xy;for(let j=0;j<60;j++){xy=await nav.evaluate(e=>({...e.dataset}));if(Number.isFinite(Number(xy.targetX))&&Number.isFinite(Number(xy.targetY)))break;await page.waitForTimeout(50);}const p=await canvas.boundingBox(),x=Number(xy.targetX),y=Number(xy.targetY);assert.ok(p&&x>=0&&x<p.width&&y>=0&&y<p.height,'target coordinate outside actual canvas');if(!config.mobile){await page.mouse.move(p.x+x,p.y+y);await page.waitForTimeout(50);}const q=await readout.evaluate(e=>({...e.dataset}));assert.deepEqual(['time','open','high','low','close'].map(k=>Number(q[k])),expected);assert.ok(Number.isFinite(Number(q.cursorPrice)));}
  const loadedMs=await open(),loaded=await heap();
  await target(firstIndex,'#local-date-oldest');assert.equal(Number((await readState()).windowStart),0);
  await target(lastIndex,'#local-date-latest');assert.equal(Number((await readState()).windowStart),config.cap-limit);
  await target(firstIndex+Math.floor(config.cap/2));const middle=await readState();
  const p=await canvas.boundingBox();
  if(!config.mobile){
   const bounds=await range.evaluate(e=>({...e.dataset})),span=Number(bounds.last)-Number(bounds.first);
   await page.mouse.move(p.x+p.width*.5,p.y+p.height*.5);await page.mouse.wheel(0,600);await page.waitForTimeout(150);
   const widened=await range.evaluate(e=>({...e.dataset}));assert.ok(Number(widened.last)-Number(widened.first)>span,'zoom out must widen visible history');
   await page.mouse.wheel(0,-250);await page.waitForTimeout(100);
   for(let i=0;i<35;i++){await page.mouse.move(p.x+p.width*.15,p.y+p.height*.5);await page.mouse.down();await page.mouse.move(p.x+p.width*.85,p.y+p.height*.5,{steps:5});await page.mouse.up();await page.waitForTimeout(40);if(Number((await readState()).windowStart)<Number(middle.windowStart))break;}
   assert.ok(Number((await readState()).windowStart)<Number(middle.windowStart),'left scroll must shift actual bounded data window');
  }else{const x=Math.round(p.x+p.width*.3),y=Math.round(p.y+p.height*.5);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});for(let i=1;i<=8;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+i*8,y}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});}
  const navigated=await heap();
  async function close(){await f.locator('#local-import-toggle').click();assert.equal(await f.locator('#local-chart canvas').count(),0);assert.equal(await f.locator('#local-files').evaluate(e=>e.files.length),0);assert.equal((await readState()).accessibleCount,undefined);return await heap();}
  const closed=await close(),secondLoadMs=await open();await target(lastIndex,'#local-date-latest');const reclosed=await close();
  assert.deepEqual(errors,[]);assert.deepEqual(uploads,[]);
  console.log('SYNTHETIC_EXTENSIVE_CHART_CAPACITY_PASS',JSON.stringify({accessible:config.cap,renderWindow:limit,viewport:config.width+'x'+config.height,mobileEmulated:config.mobile,loadedMs,secondLoadMs,before,loaded,navigated,closed,reclosed,uploads:0,scope:'page target JS heap after GC, not total browser memory'}));
  await page.close();
 }
}finally{await browser.close();await new Promise(r=>server.close(r));}
