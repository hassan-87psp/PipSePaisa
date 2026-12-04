import { chromium } from 'playwright';
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 page.on('requestfailed',r=>{if(r.url().includes('biquote.io'))console.log('REQUEST FAILED',r.url(),r.failure()?.errorText);});
 page.on('response',r=>{if(r.url().includes('biquote.io'))console.log('RESPONSE',r.status(),r.url());});
 page.on('pageerror',e=>console.log('PAGE ERROR',e.message));
 page.on('console',m=>{if(['warning','error'].includes(m.type()))console.log('BROWSER',m.text().slice(0,400));});
 await page.goto('https://www.pipsepaisa.com/advanced-chart-preview/',{waitUntil:'domcontentloaded',timeout:30000});
 for(let i=0;i<12;i++){await page.waitForTimeout(2500);console.log('DEPLOYED',await page.locator('#status').innerText().catch(()=>''),await page.locator('#price').innerText().catch(()=>''));}
 const direct=await page.evaluate(async()=>{const result={};for(const path of ['/health','/api/XAUUSD','/api/XAUUSD/ohlc?interval=1m&limit=50']){try{const r=await fetch('https://biquote.io'+path,{signal:AbortSignal.timeout(8000),credentials:'omit'});const j=await r.json();result[path]={status:r.status,keys:Object.keys(j),bars:j.bars?.length,last:j.bars?.at(-1),time:j.time};}catch(e){result[path]={error:e.message};}}return result;});
 console.log('DIRECT PROBE',JSON.stringify(direct));
}finally{await browser.close();}
