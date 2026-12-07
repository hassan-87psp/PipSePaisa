import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
const context={document:{getElementById:()=>null}};
const importer=readFileSync('advancedcharts/local-gold-history.js','utf8');
runInNewContext(importer,context);
const {parseEVGoldFiles}=context.PSPLocalGoldHistory;
const live=await fetch('https://www.pipsepaisa.com/advancedcharts/local-gold-history.js?v=1',{cache:'no-store',signal:AbortSignal.timeout(20000)});
 assert.ok(live.ok);const liveSource=await live.text();assert.ok(liveSource.includes('parseEVGoldFiles'));assert.notEqual(liveSource,importer,'Candidate must differ from currently deployed importer');
 console.log('CANDIDATE_IMPORTER_TEST: actual live HTML and provider files, candidate JS intercepted explicitly');
const browser=await chromium.launch({headless:true});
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
 let desktopCandidateServed=0;
 viewer.on('pageerror',e=>console.log('CANDIDATE_DESKTOP_PAGE_ERROR',e.message));
 viewer.on('requestfailed',r=>console.log('CANDIDATE_DESKTOP_REQUEST_FAILED',new URL(r.url()).pathname,r.failure()?.errorText));
 await viewer.route(/\/advancedcharts\/local-gold-history\.js(?:\?|$)/,async r=>{desktopCandidateServed++;console.log('CANDIDATE_DESKTOP_SCRIPT_SERVED');await r.fulfill({status:200,contentType:'application/javascript; charset=utf-8',headers:{'access-control-allow-origin':'*','cross-origin-resource-policy':'cross-origin'},body:importer});});
 const unexpectedUploads=[];
 viewer.on('request',r=>{if(!['GET','HEAD','OPTIONS'].includes(r.method()))unexpectedUploads.push(r.method());});
 const fixture='https://www.pipsepaisa.com/__history_render_acceptance_fixture__';
 await viewer.route(fixture,route=>route.fulfill({contentType:'text/html',body:'<!doctype html><iframe title="Gold history fixture" sandbox="allow-scripts" src="/advancedcharts/gold-history.html?v=4-local#fixture-history-nonce-123456" style="width:1380px;height:800px;border:0"></iframe>'}));
 await viewer.goto(fixture,{waitUntil:'domcontentloaded',timeout:60000});
 const frame=viewer.frameLocator('iframe[title="Gold history fixture"]');
 assert.equal(desktopCandidateServed,1,'Candidate asset must be served');
 await frame.locator('#local-go-date').waitFor({state:'attached',timeout:10000});
 await frame.locator('#local-import-toggle').click({timeout:30000});
 await frame.locator('#local-timeframe').selectOption('5');
 await frame.locator('#local-files').setInputFiles(buffers);
 await frame.locator('#local-confirm').check();
 const started=Date.now();
 await frame.locator('#local-load').click();
 await frame.locator('#local-status').filter({hasText:/100,000 displayed \/ 142,099 unique candles/}).waitFor({timeout:30000});
 const chart=frame.locator('#local-chart canvas').first();
 await chart.waitFor({state:'visible',timeout:10000});
 assert.ok(await chart.evaluate(c=>c.width>0&&c.height>0));
 const box=await chart.boundingBox();assert.ok(box&&box.width>100&&box.height>100);
 await viewer.mouse.move(box.x+box.width/2,box.y+box.height/2);
 await viewer.mouse.wheel(0,-550);
 await viewer.mouse.down();await viewer.mouse.move(box.x+box.width/2+100,box.y+box.height/2,{steps:12});await viewer.mouse.up();
 assert.match(await frame.locator('#local-status').innerText(),/100,000 displayed/);
 const date=frame.locator('#local-go-date'),nav=frame.locator('#local-date-status');
 const beforeNavigation=await frame.locator('#local-chart').screenshot();
 await frame.locator('#local-date-oldest').click();
 assert.match(await nav.innerText(),/Selected candle: 2024-08-04T23:55:00/);
 assert.equal(await date.inputValue(),'2024-08-04T23:55');
 await viewer.waitForTimeout(150);
 const oldScreenshot=await frame.locator('#local-chart').screenshot();
 assert.notDeepEqual(oldScreenshot,beforeNavigation,'Oldest navigation must change the rendered chart');
 await frame.locator('#local-date-latest').click();
 assert.match(await nav.innerText(),/Selected candle: 2025-12-31T21:55:00/);
 await date.fill('2025-06-02T12:00');
 await frame.locator('#local-date-go').click();
 const expected=result.rows.reduce((a,b)=>Math.abs(b.time-Date.parse('2025-06-02T12:00:00Z')/1000)<Math.abs(a.time-Date.parse('2025-06-02T12:00:00Z')/1000)?b:a);
 assert.equal(await nav.innerText(),'Selected candle: '+new Date(expected.time*1000).toISOString());
 await date.fill('2000-01-01T00:00');
 await frame.locator('#local-date-go').click();
 assert.match(await nav.innerText(),/outside available imported history/);
 await frame.locator('#local-import-toggle').click();
 assert.equal(await frame.locator('#local-chart canvas').count(),0,'Closing must dispose the chart canvas');
 assert.equal(await date.isDisabled(),true);
 console.log('CANDIDATE_DATE_NAVIGATION_AND_DISPOSAL_PASS');
 assert.equal(await frame.locator('#local-history').isVisible(),false);
 assert.equal(await frame.locator('#local-files').evaluate(e=>e.files.length),0);
 assert.deepEqual(unexpectedUploads,[]);
 console.log('EV_GOLD_BROWSER_RENDER_ACCEPTANCE',JSON.stringify({rows:100000,elapsedMs:Date.now()-started,sandbox:'allow-scripts',uploads:unexpectedUploads.length,clearedOnClose:true}));
 await viewer.close();

 // Repeat with a mobile Chromium viewport and real touch input, not a mocked dataset.
 const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});
 let mobileCandidateServed=0;
 mobile.on('pageerror',e=>console.log('CANDIDATE_MOBILE_PAGE_ERROR',e.message));
 mobile.on('requestfailed',r=>console.log('CANDIDATE_MOBILE_REQUEST_FAILED',new URL(r.url()).pathname,r.failure()?.errorText));
 await mobile.route(/\/advancedcharts\/local-gold-history\.js(?:\?|$)/,async r=>{mobileCandidateServed++;await r.fulfill({status:200,contentType:'application/javascript; charset=utf-8',headers:{'access-control-allow-origin':'*','cross-origin-resource-policy':'cross-origin'},body:importer});});
 const mobileUploads=[];
 mobile.on('request',r=>{if(!['GET','HEAD','OPTIONS'].includes(r.method()))mobileUploads.push(r.method());});
 await mobile.route(fixture,route=>route.fulfill({contentType:'text/html',body:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><iframe title="Gold history fixture" sandbox="allow-scripts" src="/advancedcharts/gold-history.html?v=4-local#fixture-history-nonce-123456" style="width:100%;height:780px;border:0"></iframe>'}));
 await mobile.goto(fixture,{waitUntil:'domcontentloaded',timeout:60000});
 const mf=mobile.frameLocator('iframe[title="Gold history fixture"]');
 assert.equal(mobileCandidateServed,1,'Mobile candidate asset must be served');
 await mf.locator('#local-go-date').waitFor({state:'attached',timeout:10000});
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
}finally{await browser.close();}
