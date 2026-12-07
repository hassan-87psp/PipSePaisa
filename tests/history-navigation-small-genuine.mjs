import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import os from 'node:os';
import assert from 'node:assert/strict';
const origin='https://www.pipsepaisa.com',fixture=origin+'/__history_navigation_candidate__';
const browser=await chromium.launch({headless:true});
try{
 const files=[],buffers=[];
 for(const year of [2025]){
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

 const all=JSON.parse(files[0]).map(raw=>{const [time,open,high,low,close]=Array.isArray(raw)?raw:[raw.ts,raw.o,raw.h,raw.l,raw.c];assert.ok(Number.isSafeInteger(time)&&time%300===0&&[open,high,low,close].every(x=>Number.isFinite(x)&&x>0)&&high>=Math.max(open,low,close)&&low<=Math.min(open,high,close));return [time,open,high,low,close];}).sort((a,b)=>a[0]-b[0]);
 assert.equal(new Set(all.map(r=>r[0])).size,all.length);
 console.log('RUNNER',JSON.stringify({platform:os.platform(),release:os.release(),cpu:os.cpus()[0]?.model,logicalCpus:os.cpus().length,memoryBytes:os.totalmem(),chromium:browser.version(),scope:'candidate local assets, actual provider file, desktop and mobile emulation'}));
 const localNames=new Set(['gold-history.html','gold-history.css','gold-history-view.js','local-gold-history.js']);
 const fmt=t=>new Date(t*1000).toISOString().slice(0,16);
 for(const [size,mobile] of [[10000,false],[25000,false],[40000,false],[10000,true]]){
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:900},isMobile:mobile,hasTouch:mobile});
  const errors=[],uploads=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD','OPTIONS'].includes(r.method()))uploads.push(r.method());});
  await page.route(fixture,r=>r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><iframe title="history" sandbox="allow-scripts" src="/advancedcharts/gold-history.html#fixture-history-nonce-123456" style="width:98vw;height:90vh;border:0"></iframe>'}));
  await page.route(origin+'/advancedcharts/**',r=>{const name=new URL(r.request().url()).pathname.split('/').at(-1);if(!localNames.has(name))return r.continue();return r.fulfill({status:200,contentType:name.endsWith('.html')?'text/html':name.endsWith('.css')?'text/css':'application/javascript',headers:{'access-control-allow-origin':'*','cross-origin-resource-policy':'cross-origin'},body:readFileSync('advancedcharts/'+name)});});
  await page.goto(fixture,{waitUntil:'load',timeout:60000});
  const f=page.frameLocator('iframe[title="history"]'),status=f.locator('#local-status'),nav=f.locator('#local-date-status'),visible=f.locator('#local-visible-range'),date=f.locator('#local-go-date'),period=f.locator('#local-nav-period'),canvas=f.locator('#local-chart canvas').first();
  const cdp=await page.context().newCDPSession(page);await cdp.send('Performance.enable');const heap=async()=>{const p=await cdp.send('Performance.getMetrics');return p.metrics.find(m=>m.name==='JSHeapUsedSize')?.value??null;};const heapBefore=await heap();
  await f.locator('#local-import-toggle').click();await period.waitFor({state:'visible'});await f.locator('#local-timeframe').selectOption('5');
  const sample=all.slice(-size);await f.locator('#local-files').setInputFiles({name:'XAUUSD-M5-2025-subset.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(sample))});await f.locator('#local-confirm').check();
  const t=performance.now();await f.locator('#local-load').click();await status.filter({hasText:new RegExp(size.toLocaleString('en-US')+' displayed')}).waitFor({timeout:30000});await canvas.waitFor({state:'visible'});const loadedMs=Math.round(performance.now()-t),heapLoaded=await heap();
  const anchor=sample[Math.floor(size*.7)][0];await date.fill(fmt(anchor));await f.locator('#local-date-go').click();await nav.filter({hasText:'Selected candle'}).waitFor();
  const nearest=t=>sample.reduce((a,r)=>Math.abs(r[0]-t)<Math.abs(a-t)?r[0]:a,sample[0][0]);
  for(const [kind,target] of [['day',anchor-86400],['week',anchor-604800],['month',(()=>{const d=new Date(anchor*1000),y=d.getUTCFullYear(),m=d.getUTCMonth()-1;return Date.UTC(y,m,Math.min(d.getUTCDate(),new Date(Date.UTC(y,m+1,0)).getUTCDate()),d.getUTCHours(),d.getUTCMinutes())/1000;})()]]){
    if(target<sample[0][0])continue;await date.fill(fmt(anchor));await f.locator('#local-date-go').click();await period.selectOption(kind);assert.equal(await date.inputValue(),fmt(nearest(target)));
  }
  await date.fill(fmt(anchor));await f.locator('#local-date-go').click();const day=Math.floor(anchor/86400),prev=sample.filter(r=>Math.floor(r[0]/86400)<day).at(-1)[0],prevFirst=sample.find(r=>Math.floor(r[0]/86400)===Math.floor(prev/86400))[0];await period.selectOption('observed-prev');assert.equal(await date.inputValue(),fmt(prevFirst));assert.match(await nav.textContent(),/not a verified session/);
  await period.selectOption('observed-next');assert.equal(await date.inputValue(),fmt(sample.find(r=>Math.floor(r[0]/86400)===day)[0]));
  const a=sample[Math.floor(size*.5)][0],z=sample[Math.floor(size*.5)+120][0];await f.locator('#local-range-start').fill(fmt(a));await f.locator('#local-range-end').fill(fmt(z));await f.locator('#local-range-go').click();assert.match(await nav.textContent(),/121 available candles/);
  let v;for(let i=0;i<60;i++){v=await visible.evaluate(e=>({...e.dataset}));if(Number(v.first)<=a&&Number(v.last)>=z)break;await page.waitForTimeout(25);}assert.ok(Number(v.first)<=a&&Number(v.last)>=z,JSON.stringify({expected:[a,z],actual:v}));
  await f.locator('#local-range-start').fill(fmt(sample[0][0]-86400));await f.locator('#local-range-go').click();assert.match(await nav.textContent(),/outside available/);
  await date.fill(fmt(anchor));await f.locator('#local-date-go').click();
  // Measure missing interaction metrics, without another 100K/250K/500K benchmark.
  const box=await canvas.boundingBox();let frames=[];const framePromise=f.locator('body').evaluate(()=>new Promise(resolve=>{const times=[],longTasks=[];let observer;try{observer=new PerformanceObserver(list=>longTasks.push(...list.getEntries().map(e=>e.duration)));observer.observe({type:'longtask'});}catch{}const start=performance.now();function tick(t){times.push(t);if(t-start<1200)requestAnimationFrame(tick);else{observer?.disconnect();resolve({times,longTasks});}}requestAnimationFrame(tick);}));
  let zoomMs=null,scrollMs=null,crosshairMs=null;
  if(!mobile){const before=await visible.evaluate(e=>({...e.dataset}));await page.mouse.move(box.x+box.width*.5,box.y+box.height*.5);let start=performance.now();await page.mouse.wheel(0,-350);await page.waitForFunction(()=>{const e=document.querySelector('iframe');return !!e;});for(let j=0;j<30;j++){const r=await visible.evaluate(e=>({...e.dataset}));if(r.first!==before.first||r.last!==before.last){zoomMs=Math.round(performance.now()-start);break;}await page.waitForTimeout(10);}start=performance.now();const oldRange=await visible.evaluate(e=>({...e.dataset}));await page.mouse.move(box.x+box.width*.2,box.y+box.height*.5);await page.mouse.down();await page.mouse.move(box.x+box.width*.8,box.y+box.height*.5,{steps:8});await page.mouse.up();for(let j=0;j<30;j++){const r=await visible.evaluate(e=>({...e.dataset}));if(r.first!==oldRange.first||r.last!==oldRange.last){scrollMs=Math.round(performance.now()-start);break;}await page.waitForTimeout(10);}start=performance.now();await page.mouse.move(box.x+box.width*.55,box.y+box.height*.4);for(let j=0;j<30;j++){if(await f.locator('#local-ohlc-readout').getAttribute('data-time')){crosshairMs=Math.round(performance.now()-start);break;}await page.waitForTimeout(10);}}
  const measured=await framePromise;frames=measured.times;const deltas=frames.slice(1).map((t,i)=>t-frames[i]);const fps=frames.length>1?(frames.length-1)*1000/(frames.at(-1)-frames[0]):null;
  // Reuse this already-loaded genuine M5 sample for compatible higher timeframes.
  const view=f.locator('#local-view-timeframe');
  assert.equal(await view.locator('option[value="1"]').evaluate(e=>e.disabled),true);
  assert.equal(await view.locator('option[value="2"]').evaluate(e=>e.disabled),true);
  assert.equal(await view.locator('option[value="3"]').evaluate(e=>e.disabled),true);
  for(const [target,width] of [['15',900],['60',3600],['W',null],['M',null]]){
    await view.selectOption(target);
    await status.filter({hasText:/observed UTC-derived/}).waitFor();
    assert.equal(await status.getAttribute('data-derived'),target);
    assert.ok(Number(await status.getAttribute('data-accessible-count'))>0);
    await f.locator('#local-date-oldest').click();
    const read=f.locator('#local-ohlc-readout');await read.filter({hasText:/source candles/}).waitFor();
    const actual=await read.evaluate(e=>({...e.dataset})),time=Number(actual.time);
    const bucket=t=>{if(width)return Math.floor(t/width)*width;const d=new Date(t*1000);return target==='W'?Math.floor(t/86400)*86400-((d.getUTCDay()+6)%7)*86400:Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1)/1000;};
    const inputs=sample.filter(r=>bucket(r[0])===time);
    assert.ok(inputs.length);
    assert.deepEqual(['open','high','low','close'].map(k=>Number(actual[k])),[inputs[0][1],Math.max(...inputs.map(r=>r[2])),Math.min(...inputs.map(r=>r[3])),inputs.at(-1)[4]]);
    if(!width)assert.match(await read.textContent(),/session unverified/);
  }
  await view.selectOption('5');await status.filter({hasText:new RegExp(size.toLocaleString('en-US')+' displayed')}).waitFor();
  console.log('GENUINE_PRIVATE_DERIVED_TIMEFRAME_PASS',JSON.stringify({size,mobile,targets:['15','60','W','M'],base:'5',noReimport:true}));
  await f.locator('#local-import-toggle').click();assert.equal(await f.locator('#local-chart canvas').count(),0);assert.equal(await f.locator('#local-files').evaluate(e=>e.files.length),0);await cdp.send('HeapProfiler.collectGarbage');const heapClosed=await heap();assert.deepEqual(errors,[]);assert.deepEqual(uploads,[]);
  console.log('NAVIGATION_CAPACITY',JSON.stringify({size,mobile,loadedMs,frames:frames.length,rafFps:fps,longTasks:measured.longTasks.length,maxLongTaskMs:measured.longTasks.length?Math.max(...measured.longTasks):0,meanFrameMs:deltas.length?deltas.reduce((a,b)=>a+b,0)/deltas.length:null,maxFrameMs:deltas.length?Math.max(...deltas):null,zoomMs,scrollMs,crosshairMs,heapBefore,heapLoaded,heapClosed,heapScope:'top-level CDP target, not full browser',uploads:0,cleanup:true}));
  await page.close();
 }
}finally{await browser.close();}
