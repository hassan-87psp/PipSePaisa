import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const server=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path==='/'){res.setHeader('Content-Type','text/html');return res.end('<iframe title="Advanced" sandbox="allow-scripts" src="/advanced-chart-preview/" style="width:100%;height:700px"></iframe>');}
  if(path==='/advanced-chart-preview/'||path==='/advanced-chart-preview/preview.js'){
   res.setHeader('Content-Type',path.endsWith('.js')?'application/javascript':'text/html');
   return res.end(await readFile(path.endsWith('.js')?'advanced-chart-preview/preview.js':'advanced-chart-preview/index.html'));
  }res.statusCode=404;res.end();
 }catch(e){res.statusCode=500;res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:900}});const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')console.log('Browser:',m.text());});
 await page.goto('http://127.0.0.1:'+server.address().port);
 const frame=page.frameLocator('iframe');
 await frame.locator('#status').filter({hasText:/^Live$/}).waitFor({timeout:60000});
 const first=await frame.locator('#price').innerText();assert.notEqual(first,'—');
 let changed=false;
 for(let i=0;i<60;i++){await new Promise(r=>setTimeout(r,500));const p=await frame.locator('#price').innerText();if(p!==first&&p!=='—'){changed=true;break;}}
 assert.ok(changed,'Live price must change');
 assert.ok(await frame.locator('#chart canvas').count());
 assert.deepEqual(errors,[]);
 console.log('PASS sandboxed Biquote live chart; changing prices and canvas verified');
 await page.close();
 const fallback=await browser.newPage({viewport:{width:1440,height:900}});
 await fallback.route('https://biquote.io/hubs/**',route=>route.abort());
 await fallback.goto('http://127.0.0.1:'+server.address().port);
 const stalled=fallback.frameLocator('iframe');
 await stalled.locator('#status').filter({hasText:/Snapshot/}).waitFor({timeout:20000});
 assert.notEqual(await stalled.locator('#price').innerText(),'—');
 assert.equal(await stalled.locator('#price').getAttribute('title'),'Latest candle close (not live)');
 assert.ok(await stalled.locator('#chart canvas').count());
 await fallback.close();
 console.log('PASS historical candles remain available when streaming negotiation is blocked');
}finally{if(browser)await browser.close();server.close();}
