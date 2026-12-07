import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
import {createServer} from 'node:http';
import {gunzipSync} from 'node:zlib';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
const context={document:{getElementById:()=>null}};
const importer=readFileSync('advancedcharts/local-gold-history.js','utf8');
runInNewContext(importer,context);
const {parseEVGoldFiles}=context.PSPLocalGoldHistory;
// Candidate uses exact checkout assets; live uses actual deployed assets with only the parent fixture intercepted.
const liveMode=process.env.PSP_HISTORY_LIVE==='1';
const allowed=new Map([['gold-history.html','text/html'],['gold-history.css','text/css'],['gold-history-view.js','application/javascript'],['local-gold-history.js','application/javascript']]);
const html=readFileSync('advancedcharts/gold-history.html','utf8');
const versioned=new Map([...allowed.keys()].map(name=>[name,name==='gold-history.html'?name:(html.match(new RegExp('["\\\'](?:\\./)?'+name.replaceAll('.','\\.')+'(?:\\?[^"\\\']+)?["\\\']'))?.[0]||name).replace(/^["'](?:\.\/)?|["']$/g,'')]));
const parentHtml='<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><iframe title="Gold history fixture" sandbox="allow-scripts" src="/advancedcharts/gold-history.html#fixture-history-nonce-123456" style="width:98vw;height:90vh;border:0"></iframe>';
const served=new Map();
let server=null,fixture;
if(liveMode){
 fixture='https://www.pipsepaisa.com/__history_phase01_live_fixture__';
 for(const [name,url] of versioned){
  let matched=false;
  for(let i=0;i<12;i++){try{const res=await fetch('https://www.pipsepaisa.com/advancedcharts/'+url,{cache:'no-store',signal:AbortSignal.timeout(10000)});matched=res.ok&&await res.text()===readFileSync('advancedcharts/'+name,'utf8');if(matched)break;}catch{}await new Promise(r=>setTimeout(r,5000));}
  assert.ok(matched,'Production asset mismatch: '+name);console.log('LIVE_EXACT_ASSET',name,url);
 }
}else{
 server=createServer((req,res)=>{
  const u=new URL(req.url,'http://127.0.0.1');
  if(u.pathname==='/fixture'){res.writeHead(200,{'content-type':'text/html'});res.end(parentHtml);return;}
  const name=u.pathname.split('/').at(-1);
  if(u.pathname!=='/advancedcharts/'+name||!allowed.has(name)||req.method!=='GET'){res.writeHead(404);res.end();return;}
  served.set(name,(served.get(name)||0)+1);
  res.writeHead(200,{'content-type':allowed.get(name)+'; charset=utf-8','cache-control':'no-store'});
  res.end(readFileSync('advancedcharts/'+name));
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 fixture='http://127.0.0.1:'+server.address().port+'/fixture';
}
async function openFixture(page,expectedCount){
 if(liveMode){
  await page.route(fixture,r=>r.fulfill({status:200,contentType:'text/html',body:parentHtml}));
  const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/advancedcharts/local-gold-history.js'&&r.status()===200,{timeout:30000});
  await page.goto(fixture,{waitUntil:'load',timeout:60000});
  const actual=await response;
  assert.equal(await actual.text(),importer,'Actual browser script must match deployed source');
  assert.equal(new URL(actual.url()).searchParams.get('v'),new URL('https://www.pipsepaisa.com/'+versioned.get('local-gold-history.js')).searchParams.get('v'));
 }else{
  await page.goto(fixture,{waitUntil:'load',timeout:60000});
 }
 const frame=page.frameLocator('iframe[title="Gold history fixture"]');
 await frame.locator('#local-go-date').waitFor({state:'attached',timeout:15000});
 if(!liveMode)assert.equal(served.get('local-gold-history.js'),expectedCount);
 assert.equal(await page.locator('iframe').getAttribute('sandbox'),'allow-scripts');
 return frame;
}
const browser=await chromium.launch({headless:true});
console.log(liveMode?'LIVE_EXACT_ASSETS_OPAQUE_SANDBOX':'CANDIDATE_LOCAL_EXACT_ASSETS_OPAQUE_SANDBOX');
try{
 const files=[],buffers=[];
 for(const year of [2024,2025]){
  // Reset the page for each year: clicking the currently selected instrument on
  // the previous page can deselect it and reveal all instrument downloads.
  const page=await browser.newPage({acceptDownloads:true});
  await page.goto('https://evtradelabs.com/data',{waitUntil:'domcontentloaded',timeout:60000});
  // Use actual visible controls rather than assuming a combined card title.
  for(const label of ['XAUUSD','M5',String(year)]){
   const control=page.getByRole('button',{name:label,exact:true});
   if(await control.count()===1&&await control.isVisible()){
    const selected=await control.getAttribute('aria-pressed');
    if(selected!=='true')await control.click();
   }else{
    const option=page.getByRole('option',{name:label,exact:true});
    if(await option.count()===1){const parent=option.locator('..');await parent.selectOption({label});}
   }
  }
  await page.waitForLoadState('networkidle',{timeout:12000}).catch(()=>{});
  // The actual provider page exposes one single-file button and a separate ZIP button.
  const button=page.getByRole('button',{name:'↓ Download',exact:true});
  assert.equal(await button.count(),1,'Expected one single-file download control');
  await button.waitFor({state:'visible',timeout:15000});
  console.log('EV_SELECTED_CONTROLS',JSON.stringify(await page.locator('select').evaluateAll(nodes=>nodes.map(n=>({value:n.value,label:n.selectedOptions[0]?.textContent})))));
  const requestUrls=[];const track=req=>{const u=new URL(req.url());if(u.protocol==='https:'&&!u.search)requestUrls.push(u.origin+u.pathname);};page.on('request',track);
  const [download]=await Promise.all([page.waitForEvent('download',{timeout:60000}),button.click()]);
  page.off('request',track);
  const downloadUrl=download.url();
  const evidence=[...requestUrls,downloadUrl.startsWith('https:')?new URL(downloadUrl).origin+new URL(downloadUrl).pathname:''];
  console.log('EV_SOURCE_PATHS',JSON.stringify(evidence.filter(u=>/xauusd|\.json\.gz/i.test(u)).slice(-15)));
  assert.ok(evidence.some(u=>/xauusd/i.test(u)&&/(?:\/|[-_])m5(?:\/|[-_.]|$)/i.test(u)&&u.includes(String(year))), 'Download network path must identify XAUUSD M5 and selected year');
  const name=download.suggestedFilename();
  console.log('EV_FILENAME',name);assert.match(name,/\.json\.gz$/i);assert.ok(name.includes(String(year)));
  const path=await download.path();
  const data=readFileSync(path);
  assert.ok(data.length<=32*1024*1024);
  const json=gunzipSync(data,{maxOutputLength:80*1024*1024}).toString('utf8');
  const parsed=JSON.parse(json);
  assert.ok(Array.isArray(parsed)&&parsed.length>50000);
  for(const row of parsed){const stamp=Array.isArray(row)?row[0]:row.ts;assert.equal(new Date(stamp*1000).getUTCFullYear(),year);}
  files.push(json);buffers.push({name:'XAUUSD-M5-'+year+'.json.gz',mimeType:'application/gzip',buffer:data});console.log('EV_GOLD_FILE',year,'rows',parsed.length);
  await download.delete();await page.close();
 }
 const result=parseEVGoldFiles(files,'5');
 assert.equal(result.rows.length,100000);assert.ok(result.unique>=100000);
 console.log('EV_GOLD_REAL_ACCEPTANCE',JSON.stringify({unique:result.unique,displayed:result.rows.length,duplicates:result.duplicates,first:new Date(result.rows[0].time*1000).toISOString(),last:new Date(result.rows.at(-1).time*1000).toISOString(),productionRows:0}));
 // Exercise the actual deployed local importer in an opaque sandbox, as mounted by
 // the owner bridge. Only the parent fixture is intercepted; chart assets are live.
 const viewer=await browser.newPage({viewport:{width:1440,height:900}});
 const desktopErrors=[];viewer.on('pageerror',e=>{desktopErrors.push(e.message);console.log('CANDIDATE_DESKTOP_PAGE_ERROR',e.message);});
 const unexpectedUploads=[];
 viewer.on('request',r=>{if(!['GET','HEAD','OPTIONS'].includes(r.method()))unexpectedUploads.push(r.method());});
 const frame=await openFixture(viewer,1);
 const desktopCDP=await viewer.context().newCDPSession(viewer);const desktopHeap=async()=>{await desktopCDP.send('HeapProfiler.collectGarbage');return (await desktopCDP.send('Runtime.getHeapUsage')).usedSize;};const desktopBefore=await desktopHeap();
 await frame.locator('#local-import-toggle').click({timeout:30000});
 await frame.locator('#local-timeframe').selectOption('5');
 await frame.locator('#local-files').setInputFiles(buffers);
 await frame.locator('#local-confirm').check();
 const started=Date.now();
 await frame.locator('#local-load').click();
 await frame.locator('#local-status').filter({hasText:/100,000 displayed \/ 142,099 unique candles/}).waitFor({timeout:30000});
 const desktopLoaded=await desktopHeap();
 const chart=frame.locator('#local-chart canvas').first();
 await chart.waitFor({state:'visible',timeout:10000});
 assert.ok(await chart.evaluate(c=>c.width>0&&c.height>0));
 const box=await chart.boundingBox();assert.ok(box&&box.width>100&&box.height>100);
 await viewer.mouse.move(box.x+box.width/2,box.y+box.height/2);
 await viewer.mouse.wheel(0,-550);
 await viewer.mouse.down();await viewer.mouse.move(box.x+box.width/2+100,box.y+box.height/2,{steps:12});await viewer.mouse.up();
 assert.match(await frame.locator('#local-status').innerText(),/100,000 displayed/);
 const date=frame.locator('#local-go-date'),nav=frame.locator('#local-date-status'),readout=frame.locator('#local-ohlc-readout'),range=frame.locator('#local-visible-range');
 const byTime=new Map(result.rows.map(r=>[r.time,r]));
 async function checkReadout(){const v=await readout.evaluate(e=>({...e.dataset}));const expected=byTime.get(Number(v.time));assert.ok(expected,'Crosshair time must identify genuine candle');for(const k of ['open','high','low','close'])assert.equal(Number(v[k]),expected[k],k+' must match original source');assert.ok(Number.isFinite(Number(v.cursorPrice)));return v;}
 async function checkVisible(t){let v;for(let i=0;i<60;i++){v=await range.evaluate(e=>({...e.dataset}));if(Number(v.first)<=t&&Number(v.last)>=t)return;await viewer.waitForTimeout(50);}assert.fail('Selected candle '+t+' outside actual visible range '+JSON.stringify(v));}
 async function checkMouse(target){const p=await chart.boundingBox();let x=p.width*.5,y=p.height*.5;
 if(target){let xy;for(let i=0;i<60;i++){xy=await nav.evaluate(e=>({...e.dataset}));if(Number.isFinite(Number(xy.targetX))&&Number.isFinite(Number(xy.targetY)))break;await viewer.waitForTimeout(50);}x=Number(xy.targetX);y=Number(xy.targetY);assert.ok(x>=0&&x<p.width&&y>=0&&y<p.height,'Known candle coordinate must be inside rendered pane');}
 const delta=Math.min(30,y,p.height-y-1);assert.ok(delta>=1);
 await viewer.mouse.move(p.x+x,p.y+y-delta);await viewer.waitForTimeout(30);const a=await checkReadout();
 await viewer.mouse.move(p.x+x,p.y+y+delta);await viewer.waitForTimeout(30);const b=await checkReadout();
 assert.equal(a.time,b.time);assert.ok(Number(a.cursorPrice)>Number(b.cursorPrice),'Price scale must decrease downwards');
 if(target){await viewer.mouse.move(p.x+x,p.y+y);await viewer.waitForTimeout(30);const q=await checkReadout();assert.equal(Number(q.time),target.time,'Pointer must select exact genuine target candle');const perPixel=Math.abs(Number(a.cursorPrice)-Number(b.cursorPrice))/(2*delta);assert.ok(Math.abs(Number(q.cursorPrice)-target.close)<=perPixel*2+0.001,'Coordinate conversion must match known close within two physical pixels');}
 }
 async function checkScale(target){const p=await chart.boundingBox(),v=await range.evaluate(e=>({...e.dataset})),xy=await nav.evaluate(e=>({...e.dataset}));const visibleRows=result.rows.filter(r=>r.time>=Number(v.first)&&r.time<=Number(v.last));assert.ok(visibleRows.length);const hi=Math.max(...visibleRows.map(r=>r.high)),lo=Math.min(...visibleRows.map(r=>r.low));const x=Number(xy.targetX);assert.ok(x>=0&&x<p.width);await viewer.mouse.move(p.x+x,p.y+5);await viewer.waitForTimeout(30);const top=await checkReadout();await viewer.mouse.move(p.x+x,p.y+p.height-5);await viewer.waitForTimeout(30);const bottom=await checkReadout();assert.equal(Number(top.time),target.time);assert.equal(Number(bottom.time),target.time);const tolerance=Math.abs(Number(top.cursorPrice)-Number(bottom.cursorPrice))/(p.height-10)*6+0.001;assert.ok(Number(top.cursorPrice)+tolerance>=hi,'Visible high must fit automatic price scale');assert.ok(Number(bottom.cursorPrice)-tolerance<=lo,'Visible low must fit automatic price scale');}
 const beforeNavigation=await frame.locator('#local-chart').screenshot();
 await frame.locator('#local-date-oldest').click();
 assert.match(await nav.innerText(),/Selected candle: 2024-08-04T23:55:00/);
 assert.equal(await date.inputValue(),'2024-08-04T23:55');
 await viewer.waitForTimeout(150);
 await checkVisible(result.rows[0].time);await checkMouse(result.rows[0]);await checkScale(result.rows[0]);
 const oldScreenshot=await frame.locator('#local-chart').screenshot();
 assert.notDeepEqual(oldScreenshot,beforeNavigation,'Oldest navigation must change the rendered chart');
 await frame.locator('#local-date-latest').click();
 assert.match(await nav.innerText(),/Selected candle: 2025-12-31T21:55:00/);
 await checkVisible(result.rows.at(-1).time);await checkMouse(result.rows.at(-1));await checkScale(result.rows.at(-1));
 await date.fill('2025-06-02T12:00');
 await frame.locator('#local-date-go').click();
 const expected=result.rows.reduce((a,b)=>Math.abs(b.time-Date.parse('2025-06-02T12:00:00Z')/1000)<Math.abs(a.time-Date.parse('2025-06-02T12:00:00Z')/1000)?b:a);
 assert.equal(await nav.innerText(),'Selected candle: '+new Date(expected.time*1000).toISOString());await checkVisible(expected.time);await checkMouse(expected);await checkScale(expected);
 await viewer.mouse.wheel(0,-200);await viewer.waitForTimeout(100);await checkMouse();
 const p=await chart.boundingBox();await viewer.mouse.down();await viewer.mouse.move(p.x+p.width*.6,p.y+p.height*.65,{steps:8});await viewer.mouse.up();await viewer.waitForTimeout(100);await checkMouse();
 const desktopNavigated=await desktopHeap();
 assert.deepEqual(desktopErrors,[]);console.log('GENUINE_CROSSHAIR_OHLC_VISIBLE_RANGE_PRICE_DIRECTION_PASS');
 await date.fill('2000-01-01T00:00');
 await frame.locator('#local-date-go').click();
 assert.match(await nav.innerText(),/outside available imported history/);
 await frame.locator('#local-import-toggle').click();
 assert.equal(await frame.locator('#local-chart canvas').count(),0,'Closing must dispose the chart canvas');
 assert.equal(await date.isDisabled(),true);
 console.log('CANDIDATE_DATE_NAVIGATION_AND_DISPOSAL_PASS');
 assert.equal(await frame.locator('#local-history').isVisible(),false);
 assert.equal(await frame.locator('#local-files').evaluate(e=>e.files.length),0);
 const desktopClosed=await desktopHeap();
 // Reopen the actual chart, load the same genuine source files and dispose again.
 await frame.locator('#local-import-toggle').click();
 await frame.locator('#local-timeframe').selectOption('5');
 await frame.locator('#local-files').setInputFiles(buffers);
 await frame.locator('#local-confirm').check();
 await frame.locator('#local-load').click();
 await frame.locator('#local-status').filter({hasText:/100,000 displayed \/ 142,099 unique candles/}).waitFor({timeout:30000});
 assert.ok(await chart.isVisible());const desktopReopened=await desktopHeap();
 await frame.locator('#local-import-toggle').click();
 assert.equal(await frame.locator('#local-chart canvas').count(),0);
 assert.equal(await frame.locator('#local-files').evaluate(e=>e.files.length),0);
 const desktopReclosed=await desktopHeap();
 // Delay the real File stream in this test only so an in-flight cancellation is deterministic.
 // No change to file contents or production code. The input is actual downloaded JSON.
 await frame.locator('html').evaluate(()=>{const original=File.prototype.stream;globalThis.__historyOriginalStream=original;File.prototype.stream=function(){const inner=original.call(this).getReader();let stopped=false;return new ReadableStream({async pull(out){document.documentElement.dataset.historyReadStarted='1';await new Promise(r=>setTimeout(r,1000));if(stopped)return;const n=await inner.read();if(stopped)return;if(n.done)out.close();else out.enqueue(n.value);},cancel(){stopped=true;document.documentElement.dataset.historyReadCancelled='1';return inner.cancel();}});};});
 await frame.locator('#local-import-toggle').click();
 await frame.locator('#local-timeframe').selectOption('5');
 await frame.locator('#local-files').setInputFiles({name:'XAUUSD-M5-2024.json',mimeType:'application/json',buffer:Buffer.from(files[0])});
 await frame.locator('#local-confirm').check();
 await frame.locator('#local-load').click();
 await frame.locator('html[data-history-read-started="1"]').waitFor({state:'attached',timeout:5000});
 await frame.locator('#local-import-toggle').click();
 await frame.locator('html[data-history-read-cancelled="1"]').waitFor({state:'attached',timeout:5000});
 await viewer.waitForTimeout(1100);
 assert.equal(await frame.locator('#local-chart canvas').count(),0);
 assert.equal(await frame.locator('#local-files').evaluate(e=>e.files.length),0);
 assert.equal(await frame.locator('#local-status').innerText(),'No files imported.');
 await frame.locator('html').evaluate(()=>{File.prototype.stream=globalThis.__historyOriginalStream;delete globalThis.__historyOriginalStream;});
 assert.deepEqual(desktopErrors,[]);
 console.log('DESKTOP_HEAP_AND_CANCELLATION_PASS',JSON.stringify({desktopBefore,desktopLoaded,desktopNavigated,desktopClosed,desktopReopened,desktopReclosed,scope:'page target JS heap after forced GC, not total browser memory',reopened:true,realFileStreamCancelled:true}));
 assert.deepEqual(unexpectedUploads,[]);
 console.log('EV_GOLD_BROWSER_RENDER_ACCEPTANCE',JSON.stringify({rows:100000,elapsedMs:Date.now()-started,sandbox:'allow-scripts',uploads:unexpectedUploads.length,clearedOnClose:true}));
 await viewer.close();

 // Repeat with a mobile Chromium viewport and real touch input, not a mocked dataset.
 const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
 mobile.on('pageerror',e=>console.log('CANDIDATE_MOBILE_PAGE_ERROR',e.message));
 const mobileUploads=[];
 mobile.on('request',r=>{if(!['GET','HEAD','OPTIONS'].includes(r.method()))mobileUploads.push(r.method());});
 const mf=await openFixture(mobile,2);
 const cdp=await mobile.context().newCDPSession(mobile);
 await cdp.send('Performance.enable');
 const heap=async()=>{const result=await cdp.send('Runtime.getHeapUsage');return result.usedSize;};
 const heapBefore=await heap();
 await mf.locator('#local-import-toggle').click({timeout:30000});
 await mf.locator('#local-timeframe').selectOption('5');
 await mf.locator('#local-files').setInputFiles(buffers);
 await mf.locator('#local-confirm').check();
 const mobileStarted=performance.now();
 await mf.locator('#local-load').click();
 await mf.locator('#local-status').filter({hasText:/100,000 displayed \/ 142,099 unique candles/}).waitFor({timeout:30000});
 const mc=mf.locator('#local-chart canvas').first();
 await mc.waitFor({state:'visible',timeout:10000});
 const mb=await mc.boundingBox();assert.ok(mb&&mb.width>100&&mb.height>100);
 assert.ok(await mc.evaluate(c=>c.width>0&&c.height>0));
 const loadedMs=Math.round(performance.now()-mobileStarted);
 const heapLoaded=await heap();
 const x=Math.round(mb.x+mb.width/2),y=Math.round(mb.y+mb.height/2);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
 for(let i=1;i<=8;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+i*8,y}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 assert.match(await mf.locator('#local-status').innerText(),/100,000 displayed/);
 await mf.locator('#local-import-toggle').click();
 assert.equal(await mf.locator('#local-history').isVisible(),false);
 assert.equal(await mf.locator('#local-chart canvas').count(),0);
 assert.equal(await mf.locator('#local-files').evaluate(e=>e.files.length),0);
 assert.deepEqual(mobileUploads,[]);
 await cdp.send('HeapProfiler.collectGarbage');
 const heapAfter=await heap();
 assert.ok([heapBefore,heapLoaded,heapAfter].every(Number.isFinite));
 console.log('EV_GOLD_MOBILE_BROWSER_ACCEPTANCE',JSON.stringify({rows:100000,viewport:'390x844',loadedMs,heapBefore,heapLoaded,heapAfter,heapScope:'page CDP target; not total browser or iframe process memory',uploads:mobileUploads.length,touchDrag:true,clearedFile:true}));
 await mobile.close();
 if(liveMode)console.log('PRODUCTION_PRIVATE_HISTORY_BROWSER_ACCEPTANCE_PASS');
}finally{await browser.close();if(server)await new Promise(resolve=>server.close(resolve));}
