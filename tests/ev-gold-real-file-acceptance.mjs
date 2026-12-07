import {chromium} from 'playwright';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
const context={document:{getElementById:()=>null}};
const importer=readFileSync('advancedcharts/local-gold-history.js','utf8');
runInNewContext(importer,context);
const {parseEVGoldFiles}=context.PSPLocalGoldHistory;
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({acceptDownloads:true});
 await page.goto('https://evtradelabs.com/data',{waitUntil:'domcontentloaded',timeout:60000});
 const files=[];
 for(const year of [2024,2025]){
  for(const label of ['XAUUSD','M5',String(year)]){
   const button=page.getByRole('button',{name:label,exact:true});
   if(await button.count()===1&&await button.isVisible()&&await button.getAttribute('aria-pressed')!=='true')await button.click();
  }
  const title=page.getByText(new RegExp('^XAUUSD\\s+M5\\s+'+year+'$')).first();
  const card=title.locator('xpath=ancestor::*[.//button[contains(normalize-space(.),"Download")] or .//a[contains(normalize-space(.),"Download")]][1]');
  const button=card.getByText(/Download/).filter({hasNotText:/ZIP/}).last();
  await button.waitFor({timeout:15000});
  const [download]=await Promise.all([page.waitForEvent('download',{timeout:60000}),button.click()]);
  const name=download.suggestedFilename();
  assert.match(name,/\.json\.gz$/i);
  const path=await download.path();
  const data=readFileSync(path);
  assert.ok(data.length<=32*1024*1024);
  const json=gunzipSync(data,{maxOutputLength:80*1024*1024}).toString('utf8');
  const parsed=JSON.parse(json);
  assert.ok(Array.isArray(parsed)&&parsed.length>50000);
  for(const row of parsed){const stamp=Array.isArray(row)?row[0]:row.ts;assert.equal(new Date(stamp*1000).getUTCFullYear(),year);}
  files.push(json);console.log('EV_GOLD_FILE',year,'rows',parsed.length);
  await download.delete();
 }
 const result=parseEVGoldFiles(files,'5');
 assert.equal(result.rows.length,100000);assert.ok(result.unique>=100000);
 console.log('EV_GOLD_REAL_ACCEPTANCE',JSON.stringify({unique:result.unique,displayed:result.rows.length,duplicates:result.duplicates,first:new Date(result.rows[0].time*1000).toISOString(),last:new Date(result.rows.at(-1).time*1000).toISOString(),productionRows:0}));
 const live=await fetch('https://www.pipsepaisa.com/advancedcharts/local-gold-history.js?v=1',{cache:'no-store',signal:AbortSignal.timeout(20000)});
 assert.ok(live.ok);assert.equal(await live.text(),importer);
 console.log('LIVE_IMPORTER_EXACT_MATCH');
}finally{await browser.close();}
