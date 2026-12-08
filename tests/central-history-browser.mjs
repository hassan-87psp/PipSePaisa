import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium} from 'playwright';
import os from 'node:os';
const origin='https://www.pipsepaisa.com',root=origin+'/advancedcharts/',nonce='fixture-owner-1234567890';
const parentHtml=`<!doctype html><html><body><div id="host" style="height:95vh;display:flex;flex-direction:column"></div><style>iframe{width:100%;flex:1;min-height:0;border:0}</style><script type="module">
import {mountGoldHistory} from './gold-history-bridge.mjs';
window.calls=[];window.recovered=false;window.delayM1=false;window.current=true;
const client={auth:{getSession:async()=>({data:{session:{user:{id:'fixture-owner'},access_token:'fixture.token'}}})},rpc:async()=>({data:true})};
const start=Date.UTC(2024,0,1),step=300000;
const make=(q,i)=>({instrument:q.symbol,resolution:q.target,provider:'fixture',upstreamSource:'fixture-upstream',sourceSymbol:q.symbol,priceBasis:'bid',calendarId:'fixture-calendar',sourceTimezone:'UTC',volumeType:'none',volume:null,closed:true,completion:'closed',revision:'fixture',openTime:start+i*step,endTime:start+(i+1)*step,open:100,high:103,low:99,close:102});
const request=async(url,init)=>{
 const {mode,query:q}=JSON.parse(init.body);window.calls.push({mode,q,authorized:init.headers.Authorization==='Bearer fixture.token',cache:init.cache});
 if(mode==='gold-history')return {ok:false,status:503};
 if(window.delayM1&&q.target==='M1')await new Promise(r=>setTimeout(r,600));
 const available=Array.from({length:200},(_,i)=>i).filter(i=>window.recovered||i!==160).map(i=>make(q,i)).filter(b=>b.openTime>=q.start&&b.endTime<=q.end);
 const selected=q.direction==='backward'?available.slice(-80):available.slice(0,1000);
 const prior=selected[0]?.openTime,seriesId=q.target==='M1'?1:q.target==='M2'?2:3;
 const cursor=(direction,time)=>({seriesId,symbol:q.symbol,target:q.target,rangeStart:q.start,rangeEnd:q.end,direction,time});
 return {ok:true,json:async()=>({symbol:q.symbol,target:q.target,seriesId,provider:'fixture',upstreamSource:'fixture-upstream',priceBasis:'bid',calendarId:'fixture-calendar',sourceResolution:q.target,origin:'native',continuityGuaranteed:false,bars:selected,previousCursor:available.length>selected.length&&prior>q.start?cursor('backward',prior):null,nextCursor:null})};
};
window.dispose=mountGoldHistory({client,request,owner:'fixture-owner',isCurrent:()=>window.current,host:document.querySelector('#host'),win:window,doc:document,centralEnabled:true});
</script></body></html>`;
const browser=await chromium.launch({headless:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error('PAGE_ERROR',e.stack);});page.on('console',m=>{if(['error','warning'].includes(m.type()))console.error('CONSOLE_'+m.type().toUpperCase(),m.text());});page.on('requestfailed',r=>console.error('REQUEST_FAILED',r.url(),r.failure()));
 await page.route('https://cdn.jsdelivr.net/npm/lightweight-charts@5.0.8/dist/lightweight-charts.standalone.production.js',r=>r.fulfill({contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:readFileSync(new URL('../node_modules/lightweight-charts/dist/lightweight-charts.standalone.production.js',import.meta.url))}));
 await page.route(root+'**',route=>{
  const u=new URL(route.request().url()),name=u.pathname.split('/').at(-1);if(name.includes('central-history'))console.log('MODULE_REQUEST',name,route.request().headers().origin??'no-origin');
  if(name==='__central-fixture')return route.fulfill({contentType:'text/html',body:parentHtml});
  if(!/^[a-zA-Z0-9._-]+$/.test(name))return route.abort();
  try{return route.fulfill({contentType:name.endsWith('.html')?'text/html':name.endsWith('.css')?'text/css':'application/javascript',headers:{'access-control-allow-origin':'*'},body:readFileSync(new URL('../advancedcharts/'+name,import.meta.url))});}catch{return route.abort();}
 });
 const started=Date.now();await page.goto(root+'__central-fixture');
 const frame=page.frameLocator('iframe'),status=frame.locator('#status');
 try{await frame.getByRole('textbox',{name:'Historical instrument'}).waitFor({timeout:15000});}catch(e){console.error('CENTRAL_BOOT_DIAGNOSTICS',JSON.stringify({frames:page.frames().map(f=>f.url()),calls:await page.evaluate(()=>window.calls??null),status:await frame.locator('#status').textContent({timeout:2000}).catch(()=>null),errors}));throw e;}
 await status.locator('xpath=self::*[@data-central-rows]').waitFor({timeout:30000});
 const initialMs=Date.now()-started,initial=Number(await status.getAttribute('data-central-rows'));
 assert.ok(initial>=80);assert.equal(await frame.locator('#resolution option').count(),18);
 const before=Number(await status.getAttribute('data-central-first'));
 await frame.locator('#older').click();
 await frame.locator('#status[data-central-first]').evaluate(e=>e.dataset.centralFirst);
 await page.waitForFunction(()=>window.calls.filter(x=>x.mode==='central-history'&&x.q.direction==='backward').length>=2);
 await frame.locator('#status').evaluate((e,old)=>new Promise((resolve,reject)=>{const t=setInterval(()=>{if(Number(e.dataset.centralFirst)<old){clearInterval(t);clearTimeout(timeout);resolve();}},20);const timeout=setTimeout(()=>{clearInterval(t);reject(Error('Older page not rendered'));},10000);}),before);
 const priorCount=Number(await status.getAttribute('data-central-rows'));
 await page.evaluate(()=>{window.recovered=true;});
 await frame.locator('#retry').click();
 await page.waitForFunction(()=>window.calls.some(x=>x.mode==='central-history'&&x.q.direction==='forward'));
 await frame.locator('#status').evaluate((e,count)=>new Promise((resolve,reject)=>{const t=setInterval(()=>{if(Number(e.dataset.centralRows)>count){clearInterval(t);clearTimeout(timeout);resolve();}},20);const timeout=setTimeout(()=>{clearInterval(t);reject(Error('Recovered observation not rendered'));},10000);}),priorCount);
 await page.evaluate(()=>{window.delayM1=true;});
 await frame.locator('#resolution').selectOption('M1');await page.waitForFunction(()=>window.calls.some(x=>x.q?.target==='M1'));
 await frame.locator('#resolution').selectOption('M2');
 await status.locator('xpath=self::*[@data-central-rows]').waitFor({timeout:15000});
 await page.waitForTimeout(750);assert.equal(await frame.locator('#resolution').inputValue(),'M2');
 assert.ok(await page.evaluate(()=>window.calls.filter(x=>x.mode==='central-history').every(x=>x.authorized&&x.cache==='no-store')));
 const renderMs=Number(await status.getAttribute('data-central-render-ms'));assert.ok(Number.isFinite(renderMs));
 await frame.locator('#history-theme').click();assert.equal(await frame.locator('body').getAttribute('data-theme'),'dark');
 assert.deepEqual(errors,[]);
 console.log('CENTRAL_CHART_BROWSER_PASS',JSON.stringify({fixtureOnly:true,initialMs,renderMs,initial,older:true,recoveredRefresh:true,staleTimeframe:true,all18Selectors:true,authenticatedParent:true,theme:true,chromium:browser.version(),cpu:os.cpus()[0]?.model}));
}finally{await browser.close();}
