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
 const page=await browser.newPage({timezoneId:'Asia/Kuala_Lumpur',viewport:{width:1440,height:900}});const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')console.log('Browser:',m.text());});
 const sockets=[];await page.routeWebSocket('wss://biquote.io/hubs/tick**',ws=>{const upstream=ws.connectToServer();sockets.push({ws,upstream});});
 await page.goto('http://127.0.0.1:'+server.address().port);
 const frame=page.frameLocator('iframe');
 await frame.locator('#status').filter({hasText:/^Live$/}).waitFor({timeout:60000});
 const first=await frame.locator('#price').innerText();assert.notEqual(first,'—');
 let changed=false;
 for(let i=0;i<60;i++){await new Promise(r=>setTimeout(r,500));const p=await frame.locator('#price').innerText();if(p!==first&&p!=='—'){changed=true;break;}}
 assert.ok(changed,'Live price must change');
 assert.ok(await frame.locator('#chart canvas').count());
 assert.deepEqual(errors,[]);
 console.log('PASS Malaysia timezone sandboxed Biquote live chart; changing prices and canvas verified');
 assert.ok(sockets.length>0,'Actual WebSocket must connect');
 const old=sockets.at(-1),before=sockets.length;old.ws.close({code:1011,reason:'Acceptance forced disconnect'});old.upstream.close({code:1000});
 let reconnected=false;for(let i=0;i<100;i++){await new Promise(r=>setTimeout(r,500));if(sockets.length>before&&(await frame.locator('#status').innerText())==='Live'){reconnected=true;break;}}
 assert.ok(reconnected,'Actual socket replacement must restore live streaming');
 const recovered=await frame.locator('#price').innerText();let moved=false;for(let i=0;i<60;i++){await new Promise(r=>setTimeout(r,500));if((await frame.locator('#status').innerText())==='Live'&&(await frame.locator('#price').innerText())!==recovered){moved=true;break;}}assert.ok(moved,'Price must move after reconnect');console.log('PASS actual forced WebSocket disconnect and live price recovery');
 await page.close();
 const fallback=await browser.newPage({timezoneId:'Asia/Karachi',viewport:{width:1440,height:900}});
 await fallback.route('https://biquote.io/hubs/**',route=>route.abort());
 const requestTimes=[];await fallback.route('https://biquote.io/api/XAUUSD',async route=>{requestTimes.push(Date.now());if(requestTimes.length===1){await route.fulfill({status:429,headers:{'access-control-allow-origin':'*','access-control-expose-headers':'Retry-After','Retry-After':'3','content-type':'application/json'},body:JSON.stringify({error:'rate_limited'})});}else await route.continue();});
 await fallback.goto('http://127.0.0.1:'+server.address().port);
 const stalled=fallback.frameLocator('iframe');
 await stalled.locator('#status').filter({hasText:/Live · 1s/}).waitFor({timeout:30000});
 assert.ok(requestTimes.length>=2,'Rate-limited quote request must recover');assert.ok(requestTimes[1]-requestTimes[0]>=2900,'Must honor Retry-After before retrying');console.log('PASS HTTP 429 cooldown and genuine REST recovery');
 const firstFallback=await stalled.locator('#price').innerText();assert.notEqual(firstFallback,'—');
 let fallbackChanged=false;for(let i=0;i<60;i++){await new Promise(r=>setTimeout(r,500));const next=await stalled.locator('#price').innerText();if(next!==firstFallback&&next!=='—'){fallbackChanged=true;break;}}
 assert.ok(fallbackChanged,'Actual latest quote must change with streaming blocked');
 assert.equal(await stalled.locator('#price').getAttribute('title'),'Latest indicative quote (1s polling)');
 assert.ok(await stalled.locator('#chart canvas').count());
 await fallback.close();
 const offline=await browser.newPage({timezoneId:'UTC'});await offline.route('https://biquote.io/hubs/**',r=>r.abort());await offline.route('https://biquote.io/api/XAUUSD',r=>r.abort());await offline.goto('http://127.0.0.1:'+server.address().port);const stale=offline.frameLocator('iframe');await stale.locator('#status').filter({hasText:/^Snapshot$/}).waitFor({timeout:20000});assert.equal(await stale.locator('#price').getAttribute('title'),'Latest candle close (not live)');await offline.close();console.log('PASS snapshot is not falsely labelled live');
 console.log('PASS Pakistan timezone actual changing REST quotes when streaming negotiation is blocked');
}finally{if(browser)await browser.close();server.close();}
