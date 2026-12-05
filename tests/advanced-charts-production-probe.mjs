import assert from 'node:assert/strict';
import { chromium } from 'playwright';
// Confirm already released drawing and private Pine storage assets before browser acceptance.
const site='https://www.pipsepaisa.com';
for(const path of ['/development/pine-workspace/drawing-frame-bridge.mjs','/development/pine-workspace/drawing-port.mjs','/development/pine-workspace/drawing-store.mjs','/development/pine-workspace/storage-only.mjs','/development/pine-workspace/private-store.mjs','/development/pine-workspace/editor.mjs']){
 const response=await fetch(site+path,{cache:'no-store',signal:AbortSignal.timeout(30000)});
 assert.ok(response.ok,'Production module missing: '+path);
 assert.match(response.headers.get('content-type')||'',/(?:javascript|ecmascript)/i,'Incorrect module MIME: '+path);
 assert.match(await response.text(),/export /);
}
const homepage=await fetch(site+'/',{cache:'no-store',signal:AbortSignal.timeout(30000)});
assert.ok(homepage.ok,'Public homepage unavailable');
assert.match(await homepage.text(),/PipSePaisa/i,'Unexpected homepage content');
console.log('PASS public homepage and deployed drawing/private Pine storage module availability (not authenticated CRUD)');
const browser=await chromium.launch({headless:true});
try{
 for(const [timezoneId,viewport] of [['Asia/Kuala_Lumpur',{width:1440,height:900}],['Asia/Karachi',{width:390,height:844}]]){
  const page=await browser.newPage({timezoneId,viewport});const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('https://www.pipsepaisa.com/advanced-chart-preview/',{waitUntil:'domcontentloaded',timeout:30000});
  // Crypto avoids treating a normal weekend forex closure as a transport failure.
  const history=page.waitForResponse(r=>r.url().startsWith('https://biquote.io/api/BTCUSD/ohlc?')&&r.ok(),{timeout:45000});
  await page.locator('#symbol').selectOption('BTCUSD');await history;
  await page.locator('#status').filter({hasText:/^Live(?: · 1s)?$/}).waitFor({timeout:60000});
  await page.locator('#price').filter({hasText:/[0-9]/}).waitFor({timeout:30000});
  const first=await page.locator('#price').innerText();
  let moved=false;for(let i=0;i<60;i++){await page.waitForTimeout(500);if((await page.locator('#price').innerText())!==first){moved=true;break;}}
  assert.ok(moved,'Deployed live quote must change');assert.ok(await page.locator('#chart canvas').count(),'Deployed canvas absent');
  assert.equal(await page.locator('#chart a[href*="tradingview.com"],#chart #tv-attr-logo').count(),0,'Canvas attribution logo still rendered');
  const attribution=page.locator('.foot a[href="https://www.tradingview.com/"]');
  assert.ok(await attribution.isVisible(),'Required attribution link not visible');
  assert.match(await page.locator('.foot').innerText(),/Lightweight Charts/);
  assert.deepEqual(errors,[]);console.log('PASS deployed public chart and attribution',timezoneId,viewport.width);
  await page.close();
 }
 const guest=await browser.newPage();
 const response=await guest.goto('https://www.pipsepaisa.com/advancedcharts',{waitUntil:'domcontentloaded',timeout:30000});
 assert.ok(response&&response.ok(),'Production dashboard route unavailable');
 await guest.waitForURL(url=>url.pathname==='/dashboard/'||url.pathname==='/sign-in/',{timeout:20000});
 await guest.waitForTimeout(3000);
 assert.equal(await guest.locator('#pspAdvancedLiveHost iframe').count(),0,'Unauthenticated dashboard must not mount private workspace');
 console.log('PASS production guest route isolation; authenticated acceptance remains separate');
 await guest.close();
}finally{await browser.close();}
