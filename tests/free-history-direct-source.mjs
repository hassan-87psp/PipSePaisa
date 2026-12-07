import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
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
 for(const symbol of ['EURUSD','GBPUSD','XAGUSD','BTCUSD','ETHUSD','DJ','USDJPY','EURGBP','GBPJPY','AUDUSD','USDCHF','NQ','SP500','BRENT','WTI','DAX','FTSE','NIKKEI']){
  const spec=evDownloadSpec(symbol,'D',2025,2025);
  const p=await parseCompactFiles(spec.inputs,'D',600000,{read:readEVPublicYear,maxFiles:spec.maxFiles});assert.ok(p.count>100);
  console.log('GENUINE_FREE_DAILY_SAMPLE',symbol,p.count,new Date(p.times[0]*1000).toISOString(),new Date(p.times.at(-1)*1000).toISOString());
 }
}else{
 const spec=evDownloadSpec('XAUUSD','240',2003,2025);
 const gold=[];let goldCount=0;
 for(const input of spec.inputs){const raw=await readEVPublicYear(input);goldCount+=JSON.parse(raw).length;gold.push({name:'XAUUSD-H4-'+input.year+'.json.gz',mimeType:'application/gzip',buffer:gzipSync(raw)});}
 const eurSpec=evDownloadSpec('EURUSD','D',2025,2025).inputs[0];
 const eurRaw=await readEVPublicYear(eurSpec),eurCount=JSON.parse(eurRaw).length,eur={name:'EURUSD-D1-2025.json.gz',mimeType:'application/gzip',buffer:gzipSync(eurRaw)};
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900}});
  const fixture='https://www.pipsepaisa.com/__free_history_candidate__';
  const writes=[];
  page.on('request',r=>{if(!['GET','HEAD','OPTIONS'].includes(r.method()))writes.push(r.url());});
  await page.route(fixture,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><iframe sandbox="allow-scripts" src="/advancedcharts/gold-history.html?v=9-free-source#fixture-nonce" style="width:1380px;height:800px;border:0"></iframe>'}));
  await page.route('https://www.pipsepaisa.com/advancedcharts/**',r=>{
   const name=new URL(r.request().url()).pathname.split('/').at(-1);
   if(!['gold-history.html','gold-history.css','gold-history-view.js','local-gold-history.js'].includes(name))return r.abort();
   return r.fulfill({contentType:name.endsWith('.html')?'text/html':name.endsWith('.css')?'text/css':'application/javascript',body:readFileSync('advancedcharts/'+name)});
  });
  await page.goto(fixture,{waitUntil:'domcontentloaded',timeout:60000});
  const frame=page.frameLocator('iframe');
  await frame.locator('#local-import-toggle').click({timeout:30000});
  await frame.locator('#local-source-symbol').selectOption('XAUUSD');
  await frame.locator('#local-timeframe').selectOption('240');
  await frame.locator('#local-history-capacity').selectOption('600000');
  await frame.locator('#local-files').setInputFiles(gold);
  await frame.locator('#local-confirm').check();
  await frame.locator('#local-load').click();
  const status=frame.locator('#local-status');
  await status.filter({hasText:/unique candles/}).waitFor({timeout:65000});
  assert.equal(Number(await status.getAttribute('data-accessible-count')),goldCount);
  assert.match(await frame.locator('#local-date-status').innerText(),/2003-05-05/);
  assert.match(await frame.locator('#local-date-status').innerText(),/2025-12-31/);
  await frame.locator('#local-view-timeframe').selectOption('480');
  await status.filter({hasText:/observed UTC-derived H8 candles/}).waitFor();
  await frame.locator('#local-view-timeframe').selectOption('M');
  await status.filter({hasText:/observed UTC-derived MN1 candles/}).waitFor();
  assert.ok(await frame.locator('#local-chart canvas').first().isVisible());
  await frame.locator('#local-source-symbol').selectOption('EURUSD');
  await frame.locator('#local-timeframe').selectOption('D');
  await frame.locator('#local-files').setInputFiles(gold.slice(0,1));
  await frame.locator('#local-confirm').check();
  await frame.locator('#local-load').click();
  await status.filter({hasText:/Filename must identify/}).waitFor();
  await frame.locator('#local-files').setInputFiles([eur]);
  await frame.locator('#local-confirm').check();
  await frame.locator('#local-load').click();
  await status.filter({hasText:/unique candles.*UTC.*private/}).waitFor({timeout:65000});
  assert.match(await frame.locator('header strong').innerText(),/EURUSD/);
  assert.equal(Number(await status.getAttribute('data-accessible-count')),eurCount);
  assert.deepEqual(writes,[]);
  console.log('REAL_FREE_FILE_HISTORY_BROWSER_PASS',JSON.stringify({goldH4:goldCount,goldEarliest:'2003-05-05',derivedH8:true,derivedMN1:true,eurusdD1:eurCount,wrongSymbolRejected:true,uploads:0,ownerSession:false}));
 }finally{await browser.close();}
}
