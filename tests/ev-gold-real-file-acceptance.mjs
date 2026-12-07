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
 const files=[];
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
  files.push(json);console.log('EV_GOLD_FILE',year,'rows',parsed.length);
  await download.delete();await page.close();
 }
 const result=parseEVGoldFiles(files,'5');
 assert.equal(result.rows.length,100000);assert.ok(result.unique>=100000);
 console.log('EV_GOLD_REAL_ACCEPTANCE',JSON.stringify({unique:result.unique,displayed:result.rows.length,duplicates:result.duplicates,first:new Date(result.rows[0].time*1000).toISOString(),last:new Date(result.rows.at(-1).time*1000).toISOString(),productionRows:0}));

}finally{await browser.close();}
