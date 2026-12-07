import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {chromium} from 'playwright';
const ctx={document:{getElementById:()=>null},fetch,AbortSignal,Blob,File,TextDecoder,DecompressionStream,setTimeout};
runInNewContext(readFileSync('advancedcharts/local-gold-history.js','utf8'),ctx);
const {evDownloadSpec,readEVPublicYear,parseCompactFiles}=ctx.PSPLocalGoldHistory;
assert.throws(()=>evDownloadSpec('XAUUSD','1',2003,2003));
assert.throws(()=>evDownloadSpec('XAUUSD','240',2026,2026));
assert.throws(()=>evDownloadSpec('XAUUSD','5',2003,2025));
assert.throws(()=>evDownloadSpec('../bad','240',2025,2025));
assert.throws(()=>evDownloadSpec('BTCUSD','240',2003,2003));
const mode=process.argv[2]??'source';
if(mode==='source'){
 const spec=evDownloadSpec('XAUUSD','240',2003,2025);
 const parsed=await parseCompactFiles(spec.inputs,'240',600000,{maxFiles:spec.maxFiles,read:async(input,signal)=>{const value=await readEVPublicYear(input,signal);console.log('GENUINE_EV_YEAR',input.symbol,input.year,JSON.parse(value).length);await new Promise(r=>setTimeout(r,250));return value;}});
 assert.ok(parsed.count>20000);assert.equal(parsed.unique,parsed.count);
 assert.equal(new Date(parsed.times[0]*1000).getUTCFullYear(),2003);
 assert.equal(new Date(parsed.times.at(-1)*1000).getUTCFullYear(),2025);
 console.log('GOLD_H4_GENUINE_COVERAGE',JSON.stringify({count:parsed.count,first:new Date(parsed.times[0]*1000).toISOString(),last:new Date(parsed.times.at(-1)*1000).toISOString(),duplicates:parsed.duplicates,permanentImports:0}));
 for(const symbol of ['EURUSD','GBPUSD','XAGUSD','BTCUSD','ETHUSD','DJ']){
  const spec=evDownloadSpec(symbol,'D',2025,2025);
  const p=await parseCompactFiles(spec.inputs,'D',600000,{read:readEVPublicYear,maxFiles:spec.maxFiles});assert.ok(p.count>100);
  console.log('GENUINE_FREE_DAILY_SAMPLE',symbol,p.count,new Date(p.times[0]*1000).toISOString(),new Date(p.times.at(-1)*1000).toISOString());
 }
}else{
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const fixture='https://www.pipsepaisa.com/__free_history_candidate__';
  const requests=[],writes=[];
  page.on('request',r=>{if(r.url().startsWith('https://evtradelabs.com/'))requests.push(r.url());if(!['GET','HEAD','OPTIONS'].includes(r.method()))writes.push(r.url());});
  await page.route(fixture,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><iframe sandbox="allow-scripts" src="/advancedcharts/gold-history.html?v=9-free-source#fixture-nonce" style="width:1380px;height:800px;border:0"></iframe>'}));
  await page.route('https://www.pipsepaisa.com/advancedcharts/**',r=>{
   const name=new URL(r.request().url()).pathname.split('/').at(-1);
   if(!['gold-history.html','gold-history.css','gold-history-view.js','local-gold-history.js'].includes(name))return r.abort();
   return r.fulfill({contentType:name.endsWith('.html')?'text/html':name.endsWith('.css')?'text/css':'application/javascript',body:readFileSync('advancedcharts/'+name)});
  });
  await page.goto(fixture,{waitUntil:'domcontentloaded',timeout:60000});
  const frame=page.frameLocator('iframe');
  await frame.locator('#local-import-toggle').click({timeout:30000});
  await frame.locator('#ev-public-consent').check();
  await frame.locator('#ev-public-first').fill('2025');
  await frame.locator('#ev-public-last').fill('2025');
  await frame.locator('#ev-public-load').click();
  const status=frame.locator('#local-status');
  await status.filter({hasText:/unique XAUUSD H4 candles|Free history unavailable/}).waitFor({timeout:65000});
  const result=await status.innerText();console.log('REAL_CROSS_ORIGIN_FREE_HISTORY',result);
  assert.match(result,/unique XAUUSD H4 candles/,'Provider must allow direct browser access; no proxy fallback');
  assert.ok(Number(await status.getAttribute('data-accessible-count'))>1000);
  await frame.locator('#local-view-timeframe').selectOption('480');
  await status.filter({hasText:/observed UTC-derived H8 candles/}).waitFor();
  assert.ok(await frame.locator('#local-chart canvas').first().isVisible());
  await frame.locator('#ev-public-symbol').selectOption('EURUSD');
  await frame.locator('#ev-public-timeframe').selectOption('D');
  await frame.locator('#ev-public-first').fill('2025');
  await frame.locator('#ev-public-last').fill('2025');
  await frame.locator('#ev-public-load').click();
  await status.filter({hasText:/unique EURUSD D1 candles|Free history unavailable/}).waitFor({timeout:65000});
  assert.match(await status.innerText(),/unique EURUSD D1 candles/);
  assert.ok(Number(await status.getAttribute('data-accessible-count'))>100);
  assert.ok(requests.some(u=>u.endsWith('/XAUUSD/H4/2025.json.gz')));
  assert.ok(requests.some(u=>u.endsWith('/EURUSD/D1/2025.json.gz')));
  assert.deepEqual(writes,[]);
  console.log('DIRECT_FREE_HISTORY_BROWSER_PASS',JSON.stringify({goldH4:true,derivedH8:true,eurusdD1:true,uploads:0,ownerSession:false}));
 }finally{await browser.close();}
}
