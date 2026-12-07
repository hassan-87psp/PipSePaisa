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
 assert.ok(live.ok);assert.equal(await live.text(),importer);
 console.log('LIVE_IMPORTER_EXACT_MATCH');
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({acceptDownloads:true});
 await page.goto('https://evtradelabs.com/data',{waitUntil:'domcontentloaded',timeout:60000});
 const files=[];
 for(const year of [2024,2025]){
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
  const candidates=page.locator('button,a[download],a[href]').filter({hasText:/download|descargar|\.json\.gz/i});
  const details=await candidates.evaluateAll((nodes,year)=>nodes.filter(n=>n.getClientRects().length).map(n=>{let a=n;let scope='';for(let i=0;a&&i<5;i++,a=a.parentElement){const t=a.innerText||'';if(t.length>1200)break;if(t.includes('XAUUSD')&&/\\bM5\\b/.test(t)&&t.includes(String(year))){scope=t.slice(0,250);break;}}return {text:(n.innerText||'').slice(0,100),scope,tag:n.tagName};}),year);
  console.log('EV_DOWNLOAD_CONTROLS',JSON.stringify(details.slice(0,20)));
  const visible=candidates.and(page.locator(':visible'));
  const matching=[];
  for(let i=0;i<details.length;i++){if(details[i].scope&&/download|descargar|\.json\.gz/i.test(details[i].text)&&!/sign up|log in|register|zip all/i.test(details[i].text))matching.push(i);}
  assert.equal(matching.length,1,'Expected exactly one visible download in selected XAUUSD/M5/year scope');
  const button=visible.nth(matching[0]);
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

}finally{await browser.close();}
