import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
const origin='https://www.pipsepaisa.com',fixture=origin+'/__history_phase01_genuine_extensive_fixture__';
const html=readFileSync('advancedcharts/gold-history.html','utf8');
const names=['gold-history.html','gold-history.css','gold-history-view.js','local-gold-history.js'];
for(const name of names){const path=name.endsWith('.html')?name:html.match(new RegExp(name.replaceAll('.','\\.')+'(?:\\?[^"<>]+)?'))?.[0];assert.ok(path);const r=await fetch(origin+'/advancedcharts/'+path,{cache:'no-store',signal:AbortSignal.timeout(15000)});assert.ok(r.ok);assert.equal(await r.text(),readFileSync('advancedcharts/'+name,'utf8'));console.log('PRODUCTION_EXTENSIVE_EXACT_ASSET',path);}
const browser=await chromium.launch({headless:true});
try{
 const files=[],buffers=[];
 for(const year of [2018,2019,2020,2021,2022,2023,2024,2025]){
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

 const map=new Map();let rawCount=0;
 for(const text of files){for(const raw of JSON.parse(text)){const [time,open,high,low,close]=Array.isArray(raw)?raw:[raw.ts,raw.o,raw.h,raw.l,raw.c];assert.ok(Number.isSafeInteger(time)&&time%300===0&&[open,high,low,close].every(x=>Number.isFinite(x)&&x>0)&&high>=Math.max(open,low,close)&&low<=Math.min(open,high,close));const r={time,open,high,low,close},prior=map.get(time);if(prior)assert.deepEqual(prior,r);map.set(time,r);rawCount++;}}
 const all=[...map.values()].sort((a,b)=>a.time-b.time);let gaps=0,maxGap=0;const gapBins={underHour:0,underDay:0,dayOrMore:0};for(let i=1;i<all.length;i++){const delta=all[i].time-all[i-1].time;if(delta>300){gaps++;maxGap=Math.max(maxGap,delta);gapBins[delta<3600?'underHour':delta<86400?'underDay':'dayOrMore']++;}}
 console.log('GENUINE_EXTENSIVE_DATA',JSON.stringify({rawCount,unique:all.length,duplicates:rawCount-all.length,first:new Date(all[0].time*1000).toISOString(),last:new Date(all.at(-1).time*1000).toISOString(),gapCandidates:gaps,maxGapSeconds:maxGap,gapBins,source:'EV Trading Labs / Dukascopy bid M5',permanentRows:0}));
 assert.ok(all.length>=250000,'Insufficient genuine data for 250K');const caps=all.length>=500000?[100000,250000,500000]:[100000,250000];
 for(const cap of caps){
  const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[],uploads=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD','OPTIONS'].includes(r.method()))uploads.push(r.method());});
  await page.route(fixture,r=>r.fulfill({status:200,contentType:'text/html',body:'<!doctype html><iframe title="history" sandbox="allow-scripts" src="/advancedcharts/gold-history.html#fixture-history-nonce-123456" style="width:98vw;height:90vh;border:0"></iframe>'}));
  await page.goto(fixture,{waitUntil:'load',timeout:60000});
  const f=page.frameLocator('iframe[title="history"]'),status=f.locator('#local-status'),range=f.locator('#local-visible-range'),nav=f.locator('#local-date-status'),readout=f.locator('#local-ohlc-readout'),canvas=f.locator('#local-chart canvas').first();
  await f.locator('#local-import-toggle').click();await f.locator('#local-history-capacity').selectOption(String(cap));await f.locator('#local-timeframe').selectOption('5');
  const selected=cap===100000?buffers.slice(-2):buffers;
  await f.locator('#local-files').setInputFiles(selected);await f.locator('#local-confirm').check();const started=performance.now();await f.locator('#local-load').click();await status.filter({hasText:new RegExp(cap.toLocaleString('en-US')+(cap===100000?' displayed':' accessible'))}).waitFor({timeout:90000});await canvas.waitFor({state:'visible'});const loadedMs=Math.round(performance.now()-started);
  if(cap!==100000){const s=await status.evaluate(e=>({...e.dataset}));assert.equal(Number(s.accessibleCount),cap);assert.equal(Number(s.windowCount),12000);}
  const expect=all.slice(-cap);
  async function target(row,button){if(button)await f.locator(button).click();else{await f.locator('#local-go-date').fill(new Date(row.time*1000).toISOString().slice(0,16));await f.locator('#local-date-go').click();}let v,xy;for(let i=0;i<60;i++){v=await range.evaluate(e=>({...e.dataset}));xy=await nav.evaluate(e=>({...e.dataset}));if(Number(v.first)<=row.time&&Number(v.last)>=row.time&&Number.isFinite(Number(xy.targetX)))break;await page.waitForTimeout(50);}assert.ok(Number(v.first)<=row.time&&Number(v.last)>=row.time,'target outside actual viewport');const p=await canvas.boundingBox();await page.mouse.move(p.x+Number(xy.targetX),p.y+Number(xy.targetY));await page.waitForTimeout(50);const q=await readout.evaluate(e=>({...e.dataset}));for(const k of ['time','open','high','low','close'])assert.equal(Number(q[k]),row[k]);assert.ok(Number.isFinite(Number(q.cursorPrice)));}
  await target(expect[0],'#local-date-oldest');await target(expect.at(-1),'#local-date-latest');await target(expect[Math.floor(cap/2)]);
  const p=await canvas.boundingBox(),before=await range.evaluate(e=>({...e.dataset}));await page.mouse.move(p.x+p.width*.5,p.y+p.height*.5);await page.mouse.wheel(0,600);await page.waitForTimeout(200);const after=await range.evaluate(e=>({...e.dataset}));assert.ok(Number(after.last)-Number(after.first)>Number(before.last)-Number(before.first),'Genuine zoom-out must widen actual visible candle range');console.log('GENUINE_ZOOM_OUT_PASS',JSON.stringify({cap,before,after}));
  await page.mouse.wheel(0,-250);await page.waitForTimeout(100);if(cap!==100000){const middle=Number(await status.getAttribute('data-window-start'));for(let i=0;i<35;i++){await page.mouse.move(p.x+p.width*.15,p.y+p.height*.5);await page.mouse.down();await page.mouse.move(p.x+p.width*.85,p.y+p.height*.5,{steps:5});await page.mouse.up();await page.waitForTimeout(40);if(Number(await status.getAttribute('data-window-start'))<middle)break;}assert.ok(Number(await status.getAttribute('data-window-start'))<middle,'Actual historical window must shift');}
  await f.locator('#local-import-toggle').click();assert.equal(await f.locator('#local-chart canvas').count(),0);assert.equal(await f.locator('#local-files').evaluate(e=>e.files.length),0);assert.deepEqual(errors,[]);assert.deepEqual(uploads,[]);console.log('GENUINE_PRODUCTION_CAPACITY_PASS',JSON.stringify({accessible:cap,renderWindow:cap===100000?cap:12000,loadedMs,first:new Date(expect[0].time*1000).toISOString(),last:new Date(expect.at(-1).time*1000).toISOString(),uploads:0}));await page.close();
 }
}finally{await browser.close();}
