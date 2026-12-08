import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chromium,firefox} from 'playwright';
import os from 'node:os';
const origin='https://www.pipsepaisa.com',root=origin+'/advancedcharts/',nonce='fixture-owner-1234567890';
const parentHtml=`<!doctype html><html><body><div id="host" style="height:95vh;display:flex;flex-direction:column"></div><style>iframe{width:100%;flex:1;min-height:0;border:0}</style><script type="module">
import {mountGoldHistory} from './gold-history-bridge.mjs';
window.calls=[];window.failNext=0;window.latency=0;window.recovered=false;window.delayM1=false;window.current=true;const capacity=Number(new URLSearchParams(location.search).get('capacity')||200);const perf=capacity>200,identityFixture=new URLSearchParams(location.search).has('switch');
const client={auth:{getSession:async()=>({data:{session:{user:{id:'fixture-owner'},access_token:'fixture.token'}}})},rpc:async()=>({data:true})};
const start=perf?Date.UTC(2000,0,1):Date.UTC(2024,0,1);
const widths={M1:60000,M2:120000,M3:180000,M5:300000,M10:600000,M15:900000,M30:1800000,M45:2700000,H1:3600000,H2:7200000,H3:10800000,H4:14400000,H6:21600000,H8:28800000,H12:43200000,D1:86400000};
const width=q=>widths[q.target]||86400000;
const begin=q=>Math.ceil(start/width(q))*width(q);
const marker=q=>identityFixture?100+10*Array.from(q.symbol).reduce((n,x)=>n+x.charCodeAt(0),0)+Object.keys(widths).concat(['W1','MN1']).indexOf(q.target)*100:100;
const make=(q,i)=>({instrument:q.symbol,resolution:q.target,provider:'fixture',upstreamSource:'fixture-upstream',sourceSymbol:q.symbol,priceBasis:'bid',calendarId:'fixture-calendar',sourceTimezone:'UTC',volumeType:'none',volume:null,closed:true,completion:'closed',revision:'fixture',openTime:begin(q)+i*width(q),endTime:begin(q)+(i+1)*width(q),open:marker(q)+(i%41)/10,high:marker(q)+3+(i%41)/10,low:marker(q)-1+(i%41)/10,close:marker(q)+2+(i%41)/10});
const request=async(url,init)=>{
 const {mode,query:q}=JSON.parse(init.body);window.calls.push({mode,q,authorized:init.headers.Authorization==='Bearer fixture.token',cache:init.cache});
 if(mode==='gold-history')return {ok:false,status:503};
 if(window.latency)await new Promise(r=>setTimeout(r,window.latency));
 if(window.failNext){const status=window.failNext;window.failNext=0;return {ok:false,status};}
 if(window.delayM1&&q.target==='M1')await new Promise(r=>setTimeout(r,600));
 const w=width(q),origin=begin(q),lo=Math.max(0,Math.ceil((q.start-origin)/w)),hi=Math.max(lo,Math.min(capacity,Math.floor((q.end-origin)/w)));
 const size=perf?q.limit:q.direction==='backward'?80:1000;
 const from=q.direction==='backward'?Math.max(lo,hi-size-(perf||window.recovered?0:1)):lo,to=q.direction==='backward'?hi:Math.min(hi,lo+size);
 let available=Array.from({length:Math.max(0,to-from)},(_,i)=>from+i).filter(i=>perf||window.recovered||i!==160).map(i=>make(q,i));
 const selected=q.direction==='backward'?available.slice(-size):available.slice(0,size);
 const prior=selected[0]?.openTime,seriesId=q.target==='M1'?1:q.target==='M2'?2:3;
 const cursor=(direction,time)=>({seriesId,symbol:q.symbol,target:q.target,rangeStart:q.start,rangeEnd:q.end,direction,time});
 return {ok:true,json:async()=>({symbol:q.symbol,target:q.target,seriesId,provider:'fixture',upstreamSource:'fixture-upstream',priceBasis:'bid',calendarId:'fixture-calendar',sourceResolution:q.target,origin:'native',continuityGuaranteed:false,bars:selected,previousCursor:prior>Math.max(q.start,origin)?cursor('backward',prior):null,nextCursor:selected.length&&selected.at(-1).endTime<Math.min(q.end,origin+capacity*w)?cursor('forward',selected.at(-1).endTime):null})};
};
window.dispose=mountGoldHistory({client,request,owner:'fixture-owner',isCurrent:()=>window.current,host:document.querySelector('#host'),win:window,doc:document,centralEnabled:true});
</script></body></html>`;
const dateMode=process.argv.includes('--date'),preloadMode=process.argv.includes('--preload'),switchMode=process.argv.includes('--switch'),activeMode=process.argv.includes('--active'),engine=process.env.PSP_BROWSER==='firefox'?'firefox':'chromium',mobile=process.env.PSP_VIEWPORT==='mobile',tablet=process.env.PSP_VIEWPORT==='tablet';
const browser=await (engine==='firefox'?firefox:chromium).launch({headless:true});
try{
 const page=await browser.newPage({viewport:mobile?{width:390,height:844}:tablet?{width:820,height:1180}:{width:1440,height:900},...(mobile&&engine==='chromium'?{isMobile:true,hasTouch:true,deviceScaleFactor:2}:{})}),errors=[];page.on('pageerror',e=>{errors.push(e.message);console.error('PAGE_ERROR',e.stack);});page.on('console',m=>{if(['error','warning'].includes(m.type()))console.error('CONSOLE_'+m.type().toUpperCase(),m.text());});page.on('requestfailed',r=>console.error('REQUEST_FAILED',r.url(),r.failure()));
 await page.route('https://cdn.jsdelivr.net/npm/lightweight-charts@5.0.8/dist/lightweight-charts.standalone.production.js',r=>r.fulfill({contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:readFileSync(new URL('../node_modules/lightweight-charts/dist/lightweight-charts.standalone.production.js',import.meta.url))}));
 await page.route(root+'**',route=>{
  const u=new URL(route.request().url()),name=u.pathname.split('/').at(-1);if(name.includes('central-history'))console.log('MODULE_REQUEST',name,route.request().headers().origin??'no-origin');
  if(name==='__central-fixture')return route.fulfill({contentType:'text/html',body:parentHtml});
  if(name==='__chart-probe.js')return route.fulfill({contentType:'application/javascript',body:`(()=>{const original=window.LightweightCharts;window.LightweightCharts={...original,createChart(...args){const chart=original.createChart(...args);window.__fixtureChart=chart;window.__chartCreates=(window.__chartCreates||0)+1;const add=chart.addSeries.bind(chart);chart.addSeries=(...a)=>{const s=add(...a);window.__fixtureSeries=s;return s;};window.__crosshairEvents=0;chart.subscribeCrosshairMove(p=>{if(p.point&&p.time!==undefined&&p.seriesData.size)window.__crosshairEvents++;});return chart;}};})();`});
  if((activeMode||switchMode||preloadMode||dateMode)&&name==='gold-history.html')return route.fulfill({contentType:'text/html',body:readFileSync(new URL('../advancedcharts/gold-history.html',import.meta.url),'utf8').replace('<script defer src="./central-history-bundle.js','<script defer src="./__chart-probe.js"></script><script defer src="./central-history-bundle.js')});
  if(!/^[a-zA-Z0-9._-]+$/.test(name))return route.abort();
  try{return route.fulfill({contentType:name.endsWith('.html')?'text/html':name.endsWith('.css')?'text/css':'application/javascript',headers:{'access-control-allow-origin':'*'},body:readFileSync(new URL('../advancedcharts/'+name,import.meta.url))});}catch{return route.abort();}
 });
 if(dateMode){
  await page.goto(root+'__central-fixture?capacity=1000000');const f=page.frameLocator('iframe'),s=f.locator('#status');await f.locator('#status[data-central-identity="XAUUSD:M5"]').waitFor({timeout:20000});const frame=page.frames().find(x=>x.url().includes('gold-history.html'));assert.ok(frame);
  const samples=[];const count=()=>page.evaluate(()=>window.calls.filter(x=>x.mode==='central-history').length);
  async function setDate(d,t,z){
   await frame.evaluate(({d,t,z})=>{const date=document.querySelector('input[type=date]'),time=document.querySelector('input[type=time]'),zone=document.querySelector('[aria-label="Historical date timezone"]');date.value=d;time.value=t;zone.value=z;zone.dispatchEvent(new Event('change'));},{d,t,z});
  }
  async function seek(d,t,z,expected,{exact=true}={}){
   await setDate(d,t,z);const n=await count(),start=performance.now();await f.getByRole('button',{name:'Go to date',exact:true}).click();
   await f.locator('#status[data-central-selected-time]:not([data-central-pending])').waitFor({timeout:20000});
   const result=await frame.evaluate(()=>{const s=document.querySelector('#status'),r=window.__fixtureChart.timeScale().getVisibleLogicalRange(),rows=window.__fixtureSeries.data(),time=Number(s.dataset.centralSelectedTime);return {requested:Number(s.dataset.centralRequestedTime),selected:time,match:s.dataset.centralDateMatch,latency:Number(s.dataset.centralDateLatency),rows:rows.length,center:(r.from+r.to)/2,index:rows.findIndex(x=>x.time===time),cache:Number(s.dataset.centralTotalCachedRows),bytes:Number(s.dataset.centralTotalCacheBytes)};});
   assert.equal(result.requested,expected);if(exact){assert.equal(result.selected,expected);assert.match(result.match,/Exact candle/);}else assert.match(result.match,/Nearest returned candle/);assert.ok(result.rows<=12000&&result.cache<=64000&&result.bytes<=2560000&&result.index>=0);const work=await count()-n;assert.ok(work<=6);samples.push({...result,requests:work,wallMs:performance.now()-start});return result;
  }
  const all=['M1','M2','M3','M5','M10','M15','M30','M45','H1','H2','H3','H4','H6','H8','H12','D1','W1','MN1'];
  for(const target of all){await f.locator('#resolution').selectOption(target);await f.locator('#status[data-central-identity="XAUUSD:'+target+'"]').waitFor({timeout:20000});await seek('2000-02-01','00:00','UTC',Date.UTC(2000,1,1)/1000);}
  await f.locator('#resolution').selectOption('M1');await f.locator('#status[data-central-identity="XAUUSD:M1"]').waitFor({timeout:20000});
  for(const [zone,clock] of [['UTC','12:00'],['Asia/Kuala_Lumpur','20:00'],['Asia/Karachi','17:00'],['America/New_York','07:00'],['Europe/London','12:00']])await seek('2000-02-01',clock,zone,Date.UTC(2000,1,1,12)/1000);
  const first=await seek('2000-01-01','00:00','UTC',Date.UTC(2000,0,1)/1000);assert.equal(first.selected,Date.UTC(2000,0,1)/1000);
  // Later dates are beyond this M1 fixture; never assert false coverage.
  for(const year of [2005,2010,2015,2020,2025])await seek(year+'-01-01','12:00','UTC',Date.UTC(year,0,1,12)/1000,{exact:false});
  await setDate('2025-03-09','02:30','America/New_York');const n=await count();await f.getByRole('button',{name:'Go to date',exact:true}).click();assert.match(await s.innerText(),/Nonexistent local time/);assert.equal(await count(),n);
  await setDate('2025-11-02','01:30','America/New_York');await f.getByRole('button',{name:'Go to date',exact:true}).click();assert.match(await s.innerText(),/Ambiguous daylight-saving time/);assert.equal(await count(),n);
  await page.evaluate(()=>{window.latency=350;});await setDate('2000-05-01','12:00','UTC');await f.getByRole('button',{name:'Go to date',exact:true}).click();await setDate('2000-03-01','12:00','UTC');await f.getByRole('button',{name:'Go to date',exact:true}).click();await f.locator('#status[data-central-selected-time]:not([data-central-pending])').waitFor({timeout:20000});assert.equal(Number(await s.getAttribute('data-central-selected-time')),Date.UTC(2000,2,1,12)/1000);
  await page.evaluate(()=>{window.latency=0;});await f.getByRole('button',{name:'Latest history',exact:true}).click();await f.locator('#status[data-central-rows]:not([data-central-pending])').waitFor();assert.equal(Number(await s.getAttribute('data-central-last')),Date.UTC(2000,0,1)/1000+999999*60);
  await page.evaluate(()=>window.dispose());assert.equal(await page.locator('iframe').count(),0);assert.deepEqual(errors,[]);
  const sorted=samples.map(x=>x.latency).sort((a,b)=>a-b);console.log('STEP16_DATE_BROWSER_PASS',JSON.stringify({fixtureOnly:true,engine,viewport:mobile?'mobile':tablet?'tablet':'desktop',all18:true,timezones:5,dstRejected:true,earliest:true,nearest:true,latest:true,rapidSelection:true,samples:samples.length,medianMs:sorted[Math.floor(sorted.length/2)],p95Ms:sorted[Math.ceil(sorted.length*.95)-1],maxMs:sorted.at(-1),maxRequests:Math.max(...samples.map(x=>x.requests)),maxRows:Math.max(...samples.map(x=>x.rows)),maxCache:Math.max(...samples.map(x=>x.cache)),maxBytes:Math.max(...samples.map(x=>x.bytes))}));
 }else if(preloadMode){
 await page.goto(root+'__central-fixture?capacity=1000000');const f=page.frameLocator('iframe'),s=f.locator('#status');await f.locator('#status[data-central-identity="XAUUSD:M5"]').waitFor({timeout:20000});const frame=page.frames().find(x=>x.url().includes('gold-history.html'));await frame.waitForFunction(()=>window.__fixtureChart);
 const original=Number(await s.getAttribute('data-central-first')),requests=await page.evaluate(()=>window.calls.filter(x=>x.mode==='central-history').length);
 await frame.evaluate(()=>window.__fixtureChart.timeScale().setVisibleLogicalRange({from:310,to:390}));
 await f.locator('#status[data-central-prefetch="ready"]').waitFor({timeout:15000});assert.equal(Number(await s.getAttribute('data-central-first')),original);assert.equal(await page.evaluate(()=>window.calls.filter(x=>x.mode==='central-history').length),requests+1);
 await frame.evaluate(()=>window.__fixtureChart.timeScale().setVisibleLogicalRange({from:20,to:100}));
 await frame.waitForFunction(old=>Number(document.querySelector('#status').dataset.centralFirst)<old,original);assert.equal(await page.evaluate(()=>window.calls.filter(x=>x.mode==='central-history').length),requests+1,'prefetched page must be reused without a duplicate network request');
 assert.ok(Number(await s.getAttribute('data-central-total-cached-rows'))<=64000);
 // Same browser/transport, 150 ms response latency, forward from an exact historical date.
 await page.evaluate(()=>{window.latency=150;});await f.getByLabel('Historical UTC date').fill('2001-01-01');await f.getByRole('button',{name:'Go to date',exact:true}).click();await f.locator('#status[data-central-rows]:not([data-central-pending])').waitFor();
 const last=Number(await s.getAttribute('data-central-last')),count=await page.evaluate(()=>window.calls.filter(x=>x.mode==='central-history').length);
 await frame.evaluate(()=>{const c=window.__fixtureChart.timeScale(),n=Number(document.querySelector('#status').dataset.centralRows);c.setVisibleLogicalRange({from:n-400,to:n-320});});
 await f.locator('#status[data-central-prefetch="ready"][data-central-prefetch-direction="forward"]').waitFor({timeout:15000});assert.equal(Number(await s.getAttribute('data-central-last')),last);
 const start=performance.now();await frame.evaluate(()=>{const n=Number(document.querySelector('#status').dataset.centralRows);window.__fixtureChart.timeScale().setVisibleLogicalRange({from:n-100,to:n-20});});await frame.waitForFunction(old=>Number(document.querySelector('#status').dataset.centralLast)>old,last);const hitMs=performance.now()-start;
 assert.equal(await page.evaluate(()=>window.calls.filter(x=>x.mode==='central-history').length),count+1);
 // Both allowed speculative requests have been spent, so the next identical forward action is foreground only.
 const prior=Number(await s.getAttribute('data-central-last')),before=await page.evaluate(()=>window.calls.filter(x=>x.mode==='central-history').length);const baseline=performance.now();await f.getByRole('button',{name:'Newer',exact:true}).click();await frame.waitForFunction(old=>Number(document.querySelector('#status').dataset.centralLast)>old,prior);const missMs=performance.now()-baseline;assert.equal(await page.evaluate(()=>window.calls.filter(x=>x.mode==='central-history').length),before+1);
 console.log('STEP15_ADAPTIVE_PREFETCH_PASS',JSON.stringify({fixtureOnly:true,backward:true,forward:true,hitMs,missMs,hits:2,backgroundRequests:2,duplicateRequests:0,rendered:Number(await s.getAttribute('data-central-rows')),cached:Number(await s.getAttribute('data-central-total-cached-rows')),packed:Number(await s.getAttribute('data-central-total-cache-bytes')),delayMs:150}));
 await page.evaluate(()=>window.dispose());assert.equal(await page.locator('iframe').count(),0);assert.deepEqual(errors,[]);console.log('STEP15_IDLE_PRELOAD_PASS',JSON.stringify({fixtureOnly:true,backgroundRequests:1,foregroundDuplicateRequests:0,noEarlyPaint:true,boundedMemory:true,disposal:true}));
 // Independent warming scenarios exercise previously authorized identities only.
 for(const other of [false,true]){
  await page.goto(root+'__central-fixture?capacity=1000000&switch=1');const f=page.frameLocator('iframe'),s=f.locator('#status');await f.locator('#status[data-central-identity="XAUUSD:M5"]').waitFor({timeout:20000});const frame=page.frames().find(x=>x.url().includes('gold-history.html'));
  async function choose(symbol,target){await frame.evaluate(({symbol,target})=>{document.querySelector('[aria-label="Historical instrument"]').value=symbol;const r=document.querySelector('#resolution');r.value=target;r.dispatchEvent(new Event('change'));},{symbol,target});await f.locator('#status[data-central-identity="'+symbol+':'+target+'"]:not([data-central-pending])').waitFor({timeout:15000});}
  const fav=other?['EURUSD','M5']:['XAUUSD','M1'];await choose(...fav);await choose('XAUUSD','M5');await choose(...fav);
  for(const x of [['BTCUSD','M5'],['US30','M5'],['XAGUSD','M5'],['WTIUSD','M5'],['GBPUSD','M5']])await choose(...x);
  await f.locator('#status[data-central-warm="ready"]').waitFor({timeout:15000});const key=await s.getAttribute('data-central-warm-identity');assert.equal(key,fav.join(':'));const q=await page.evaluate(()=>window.calls.filter(x=>x.mode==='central-history'&&x.q.limit===200).at(-1).q);assert.equal(q.symbol,fav[0]);assert.equal(q.target,fav[1]);assert.equal(q.limit,200);
  await choose(...fav);assert.equal(await s.getAttribute('data-central-cache-hit'),'true');assert.ok(Number(await s.getAttribute('data-central-total-cached-rows'))<=64000);assert.ok(Number(await s.getAttribute('data-central-total-cache-bytes'))<=2560000);
  console.log('STEP15_AUTHORIZED_WARM_PASS',JSON.stringify({kind:other?'instrument':'timeframe',identity:key,limit:200,cacheHit:true,packed:Number(await s.getAttribute('data-central-total-cache-bytes'))}));await page.evaluate(()=>window.dispose());assert.equal(await page.locator('iframe').count(),0);
 }
 }else if(switchMode){
 await page.goto(root+'__central-fixture?capacity=1000000&switch=1');
 const f=page.frameLocator('iframe'),s=f.locator('#status');await f.locator('#status[data-central-identity="XAUUSD:M5"]').waitFor({timeout:20000});
 const frame=page.frames().find(x=>x.url().includes('gold-history.html'));assert.ok(frame);await frame.waitForFunction(()=>window.__fixtureSeries?.data().length>0);const cdp=engine==='chromium'?await page.context().newCDPSession(page):null;if(cdp)await cdp.send('Performance.enable');
 const heap=async()=>{if(!cdp)return null;const p=await cdp.send('Performance.getMetrics'),d=await cdp.send('Memory.getDOMCounters');return {heap:p.metrics.find(x=>x.name==='JSHeapUsedSize').value,listeners:d.jsEventListeners,nodes:d.nodes};};
 const initial=await heap(),samples=[],frames=['M1','M2','M3','M5','M10','M15','M30','M45','H1','H2','H3','H4','H6','H8','H12','D1','W1','MN1'];let peak=initial?.heap??0,previous='XAUUSD:M5',maxRows=0,maxBytes=0;const seen=new Set();
 await frame.evaluate(()=>{window.__originalChart=window.__fixtureChart;window.__originalCanvas=document.querySelector('#chart canvas');});
 async function choose(symbol,target){const key=symbol+':'+target;if(key===previous)return;const t=Date.now();const result=await frame.evaluate(async({symbol,target,key})=>{const st=document.querySelector('#status'),input=document.querySelector('[aria-label="Historical instrument"]'),select=document.querySelector('#resolution'),start=performance.now();input.value=symbol;select.value=target;select.dispatchEvent(new Event('change'));const interaction=performance.now()-start;await new Promise((resolve,reject)=>{const until=performance.now()+12000;function poll(){if(st.dataset.centralIdentity===key&&st.dataset.centralRows)return resolve();if(performance.now()>until)return reject(Error('No correct render '+key+' '+st.textContent));requestAnimationFrame(poll);}poll();});const rows=window.__fixtureSeries.data(),last=rows.at(-1),base=100+10*Array.from(symbol).reduce((n,x)=>n+x.charCodeAt(0),0)+['M1','M2','M3','M5','M10','M15','M30','M45','H1','H2','H3','H4','H6','H8','H12','D1','W1','MN1'].indexOf(target)*100;if(!last||last.close<base+2||last.close>base+6.001)throw Error('Incorrect series price '+key);await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return {identity:key,interactionMs:interaction,firstRenderMs:Number(st.dataset.centralFirstRenderMs),paintReadyMs:performance.now()-start,cache:st.dataset.centralCacheHit==='true',cached:Number(st.dataset.centralTotalCachedRows),bytes:Number(st.dataset.centralTotalCacheBytes),rendered:rows.length,chartSame:window.__fixtureChart===window.__originalChart,canvasSame:document.querySelector('#chart canvas')===window.__originalCanvas,creates:window.__chartCreates};},{symbol,target,key});assert.ok(result.chartSame&&result.canvasSame&&result.creates===1&&result.cached<=64000&&result.bytes<=2560000&&result.rendered<=12000);assert.ok(Number.isFinite(result.firstRenderMs));result.kind=previous.split(':')[0]===symbol?'timeframe':'instrument';result.wallMs=Date.now()-t;previous=key;seen.add(target);samples.push(result);maxRows=Math.max(maxRows,result.cached);maxBytes=Math.max(maxBytes,result.bytes);const m=await heap();peak=Math.max(peak,m?.heap??0);}
 for(const target of frames)await choose('XAUUSD',target);
 for(let i=0;i<100;i++){const [symbol,target]=[['XAUUSD','M1'],['XAUUSD','M5'],['EURUSD','M5'],['BTCUSD','M5']][i%4];await choose(symbol,target);}
 assert.equal(seen.size,18);assert.ok(samples.length>=100);assert.ok(samples.some(x=>x.cache&&x.kind==='timeframe')&&samples.some(x=>x.cache&&x.kind==='instrument'));
 const requests=await page.evaluate(()=>window.calls.length);await frame.evaluate(()=>document.querySelector('#resolution').dispatchEvent(new Event('change')));assert.equal(await page.evaluate(()=>window.calls.length),requests);
 // Uncached delayed M1 request may finish after a different instrument is selected. Never paint obsolete data.
 await page.evaluate(()=>{window.delayM1=true;});await frame.evaluate(()=>{const i=document.querySelector('[aria-label="Historical instrument"]'),r=document.querySelector('#resolution');i.value='US30';r.value='M1';r.dispatchEvent(new Event('change'));});await page.waitForFunction(()=>window.calls.some(x=>x.q?.symbol==='US30'&&x.q?.target==='M1'));
 previous='US30:M1';await choose('XAUUSD','M5');await page.waitForTimeout(800);assert.equal(await s.getAttribute('data-central-identity'),'XAUUSD:M5');
 const retained=await heap();await page.evaluate(()=>window.dispose());assert.equal(await page.locator('iframe').count(),0);if(cdp)await cdp.send('HeapProfiler.collectGarbage');const disposed=await heap();assert.deepEqual(errors,[]);
 const stat=xs=>{const a=xs.slice().sort((a,b)=>a-b);return a.length?{n:a.length,median:a[Math.floor((a.length-1)*.5)],p95:a[Math.floor((a.length-1)*.95)],max:a.at(-1)}:null;};const groups={};for(const kind of ['timeframe','instrument'])for(const cache of [false,true]){const a=samples.filter(x=>x.kind===kind&&x.cache===cache);groups[kind+(cache?'Cached':'Uncached')]={interaction:stat(a.map(x=>x.interactionMs)),firstRender:stat(a.map(x=>x.firstRenderMs)),paintReady:stat(a.map(x=>x.paintReadyMs))};}
 console.log('STEP13_SWITCH_BROWSER_PASS',JSON.stringify({fixtureOnly:true,engine,viewport:mobile?'mobile-emulation':tablet?'tablet':'desktop',switches:samples.length,all18:seen.size===18,groups,initial,peakHeap:peak,retained,disposed,maxRows,maxBytes,chartRecreation:false,staleProtected:true,duplicateSelection:true}));
 }else if(!activeMode){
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
 const results=[];
 for(const count of [10000,100000,250000,500000,1000000]){
  const t=Date.now();await page.goto(root+'__central-fixture?capacity='+count);
  const f=page.frameLocator('iframe'),s=f.locator('#status');
  await f.getByRole('textbox',{name:'Historical instrument'}).waitFor({timeout:15000});
  await f.locator('#resolution').selectOption('M1');
  await f.locator('#status[data-central-rows]').waitFor({timeout:15000});
  const initialMs=Date.now()-t;
  const durations=[];
  const pages=Math.min(Math.ceil(count/1000),14);
  for(let i=1;i<pages;i++){
   const old=Number(await s.getAttribute('data-central-first'));
   if(await f.locator('#older').isDisabled())break;
   const before=Date.now();await f.locator('#older').click();
   await s.evaluate((e,old)=>new Promise((resolve,reject)=>{const timer=setInterval(()=>{if(Number(e.dataset.centralFirst)<old){clearInterval(timer);clearTimeout(timeout);resolve();}},15);const timeout=setTimeout(()=>{clearInterval(timer);reject(Error('Older page not rendered'));},10000);}),old);
   durations.push(Date.now()-before);
  }
  const cached=Number(await s.getAttribute('data-central-cached-rows')),bytes=Number(await s.getAttribute('data-central-cache-bytes')),rendered=Number(await s.getAttribute('data-central-rows'));
  assert.ok(cached>0&&cached<=64000&&bytes<=2560000&&rendered<=12000);
  assert.equal(bytes,cached*40);assert.ok(durations.length>=Math.min(pages-2,10));
  const frameIntervals=await s.evaluate(()=>new Promise(resolve=>{let last,arr=[];function next(t){if(last!=null)arr.push(t-last);last=t;if(arr.length===30)resolve(arr);else requestAnimationFrame(next);}requestAnimationFrame(next);}));
  const last=Number(await s.getAttribute('data-central-last'));
  if(count>12000){
   await f.getByRole('button',{name:'Newer',exact:true}).click();
   await s.evaluate((e,old)=>new Promise((resolve,reject)=>{const timer=setInterval(()=>{if(Number(e.dataset.centralLast)>old){clearInterval(timer);clearTimeout(timeout);resolve();}},15);const timeout=setTimeout(()=>{clearInterval(timer);reject(Error('Forward cache refetch failed'));},10000);}),last);
  }
  const current=Number(await s.getAttribute('data-central-last'));
  await f.getByRole('button',{name:'Latest history',exact:true}).click();
  await f.locator('#status[data-central-rows]').waitFor({timeout:15000});
  const expected=Date.UTC(2000,0,1)/1000+(count-1)*60;
  assert.equal(Number(await s.getAttribute('data-central-last')),expected);
  const requests=await page.evaluate(()=>window.calls.filter(x=>x.mode==='central-history').length);
  const record={accessibleFixtureRows:count,initialMs,pageNavigationMsMax:Math.max(0,...durations),cached,bytes,rendered,frameIntervalMeanMs:frameIntervals.reduce((a,b)=>a+b,0)/frameIntervals.length,frameIntervalMaxMs:Math.max(...frameIntervals),requests,forwardRefetch:count>12000,latestPosition:true};
  results.push(record);console.log('CENTRAL_INTEGRATED_CAPACITY',JSON.stringify(record));
  if(count===1000000){
   await f.getByLabel('Historical UTC date').fill('2000-01-02');await f.getByRole('button',{name:'Go to date',exact:true}).click();
   await f.locator('#status[data-central-rows]:not([data-central-pending])').waitFor({timeout:15000});
   const sought=Date.UTC(2000,0,3)/1000-60;assert.equal(Number(await s.getAttribute('data-central-last')),sought);
   assert.equal(await f.getByRole('button',{name:'Newer',exact:true}).isDisabled(),false);
   await f.getByRole('button',{name:'Newer',exact:true}).click();await s.evaluate((e,old)=>new Promise((resolve,reject)=>{const k=setInterval(()=>{if(Number(e.dataset.centralLast)>old){clearInterval(k);clearTimeout(timer);resolve();}},20);const timer=setTimeout(()=>{clearInterval(k);reject(Error('Date seek forward page missing'));},10000);}),sought);
   await f.getByRole('button',{name:'Latest history',exact:true}).click();await f.locator('#status[data-central-rows]:not([data-central-pending])').waitFor({timeout:15000});assert.equal(Number(await s.getAttribute('data-central-last')),expected);
   console.log('STEP12_DIRECT_UTC_DATE_BROWSER_PASS',JSON.stringify({fixtureOnly:true,earliestSeek:'2000-01-02',forwardRefetch:true,latestRestored:true}));
  }
  await page.evaluate(()=>window.dispose());assert.equal(await page.locator('iframe').count(),0);
 }
 assert.equal(results.length,5);assert.deepEqual(errors,[]);
 }else{
  const t=Date.now();await page.goto(root+'__central-fixture?capacity=1000000');
  const f=page.frameLocator('iframe'),s=f.locator('#status');
  await f.locator('#status[data-central-rows]').waitFor({timeout:20000});
  await f.locator('#resolution').selectOption('M1');
  await f.locator('#status[data-central-rows]').waitFor({timeout:15000});
  const frame=page.frames().find(x=>x.url().includes('gold-history.html'));assert.ok(frame);
  await frame.waitForFunction(()=>!!window.__fixtureChart);
  const initialMs=Date.now()-t;
  const metric=async cdp=>{
   if(!cdp)return null;
   const [r,d]=await Promise.all([cdp.send('Performance.getMetrics'),cdp.send('Memory.getDOMCounters')]);
   return {heapUsed:r.metrics.find(x=>x.name==='JSHeapUsedSize')?.value??null,heapTotal:r.metrics.find(x=>x.name==='JSHeapTotalSize')?.value??null,documents:d.documents,nodes:d.nodes,listeners:d.jsEventListeners};
  };
  const cdp=engine==='chromium'?await page.context().newCDPSession(page):null;if(cdp)await cdp.send('Performance.enable');
  const beforeMemory=await metric(cdp),nav=[];
  const counts=()=>page.evaluate(()=>window.calls.filter(x=>x.mode==='central-history').length);
  await page.evaluate(()=>{window.latency=45;});
  await frame.evaluate(()=>{window.__frames=[];window.__longTasks=[];window.__sample=true;let prior;function tick(now){if(!window.__sample)return;if(prior!==undefined)window.__frames.push(now-prior);prior=now;requestAnimationFrame(tick);}requestAnimationFrame(tick);if(PerformanceObserver.supportedEntryTypes.includes('longtask')){window.__observer=new PerformanceObserver(l=>window.__longTasks.push(...l.getEntries().map(x=>x.duration)));window.__observer.observe({type:'longtask',buffered:false});}});
  const box=await f.locator('#chart').boundingBox();assert.ok(box&&box.width>180&&box.height>80);
  // Real pointer movement, wheel and dragging, while edge requests are in flight.
  const gesture=async(i)=>{
   const x=box.x+box.width*(0.35+(i%4)*0.08),y=box.y+box.height*0.55;
   await page.mouse.move(x,y);await page.mouse.wheel(0,i%2?100:-100);
   await page.mouse.down();await page.mouse.move(x+(i%2?-45:45),y,{steps:6});await page.mouse.up();
   await page.mouse.move(x+18,y-15,{steps:4});
  };
  async function navigate(direction,i){
   await f.locator('#status:not([data-central-pending])').waitFor();
   const attr=direction==='backward'?'data-central-first':'data-central-last',old=Number(await s.getAttribute(attr)),n=await counts(),start=Date.now();
   await frame.evaluate(dir=>{const ts=window.__fixtureChart.timeScale(),len=Number(document.querySelector('#status').dataset.centralRows);ts.setVisibleLogicalRange(dir==='backward'?{from:5,to:85}:{from:len-85,to:len-5});},direction);
   await page.waitForFunction(({n,direction})=>window.calls.filter(x=>x.mode==='central-history').slice(n).some(x=>x.q.direction===direction),{n,direction},{timeout:10000});
   await gesture(i);
   await s.evaluate((e,a)=>new Promise((resolve,reject)=>{const k=setInterval(()=>{const v=Number(e.getAttribute(a.attr));if(a.direction==='backward'?v<a.old:v>a.old){clearInterval(k);clearTimeout(timer);resolve();}},20);const timer=setTimeout(()=>{clearInterval(k);reject(Error('Automatic edge retrieval failed: '+a.direction));},10000);}),{attr,old,direction});
   assert.ok(await counts()>n);nav.push(Date.now()-start);
  }
  for(let i=0;i<18;i++)await navigate('backward',i);
  for(let i=0;i<6;i++)await navigate('forward',i);
  await f.locator('#status:not([data-central-pending])').waitFor();
  const burst=await frame.evaluate(async()=>{const s=document.querySelector('#status'),scale=window.__fixtureChart.timeScale(),len=Number(s.dataset.centralRows),mid=Math.floor(len/2),beforeEvents=Number(s.dataset.centralRangeEvents||0),beforeChecks=Number(s.dataset.centralEdgeChecks||0);for(let i=0;i<80;i++)scale.setVisibleLogicalRange({from:mid-100+i,to:mid+100+i});await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return {events:Number(s.dataset.centralRangeEvents||0)-beforeEvents,checks:Number(s.dataset.centralEdgeChecks||0)-beforeChecks};});
  assert.ok(burst.events>0&&burst.checks<=2&&burst.checks<=burst.events,JSON.stringify(burst));console.log('STEP14_EDGE_FRAME_COALESCING_PASS',JSON.stringify(burst));

  const sampled=await frame.evaluate(()=>{window.__sample=false;window.__observer?.disconnect();return {frames:window.__frames,longTasks:window.__longTasks,crosshair:window.__crosshairEvents};});
  assert.ok(sampled.frames.length>=20);assert.ok(sampled.crosshair>0);
  const sorted=sampled.frames.slice().sort((a,b)=>a-b),q=p=>sorted[Math.min(sorted.length-1,Math.floor((sorted.length-1)*p))],mean=sorted.reduce((a,b)=>a+b,0)/sorted.length;
  const memoryAfter=await metric(cdp),cached=Number(await s.getAttribute('data-central-cached-rows')),bytes=Number(await s.getAttribute('data-central-cache-bytes')),rendered=Number(await s.getAttribute('data-central-rows'));
  assert.ok(cached<=64000&&rendered<=12000&&bytes<=2560000&&bytes===cached*40);
  // Fail a backward request under 429 and 503; keep existing candles and retry exactly the failed page.
  console.log('CENTRAL_ACTIVE_SAMPLE',JSON.stringify({engine,viewport:mobile?'mobile-emulation':tablet?'tablet-viewport':'desktop',frames:sorted.length,medianMs:q(.5),p95Ms:q(.95),maxMs:sorted.at(-1),estimatedFPS:1000/mean,over25ms:sorted.filter(x=>x>25).length,crosshair:sampled.crosshair,longTasks:sampled.longTasks,cached,bytes,rendered,beforeMemory,memoryAfter,pageNavigationMaxMs:Math.max(...nav)}));
  await page.evaluate(()=>{window.latency=0;});
  await f.locator('#status:not([data-central-pending])').waitFor();
  await frame.evaluate(()=>{const len=Number(document.querySelector('#status').dataset.centralRows),mid=Math.floor(len/2);window.__fixtureChart.timeScale().setVisibleLogicalRange({from:mid-40,to:mid+40});});
  for(const code of [429,503]){
   await f.locator('#status:not([data-central-pending])').waitFor();
   await page.evaluate(code=>{window.failNext=code;},code);
   const old=await s.getAttribute('data-central-first'),n=await counts();
   await f.locator('#older').click();await f.locator('#status[data-central-failed-direction="backward"]:not([data-central-pending])').waitFor({timeout:10000});
   const failed=await page.evaluate(()=>window.calls.filter(x=>x.mode==='central-history').at(-1).q);assert.equal(failed.direction,'backward');
   assert.equal(await s.getAttribute('data-central-first'),old);assert.ok(Number(await s.getAttribute('data-central-rows'))>0);
   await f.locator('#retry').click();await page.waitForFunction(n=>window.calls.filter(x=>x.mode==='central-history').length>=n+2,n);const retried=await page.evaluate(()=>window.calls.filter(x=>x.mode==='central-history').at(-1).q);assert.deepEqual(retried,failed);console.log('RETRY_DIRECTION_VERIFIED',code,failed.direction,failed.end);
   await s.evaluate((e,old)=>new Promise((resolve,reject)=>{const k=setInterval(()=>{if(e.dataset.centralFirst!==old){clearInterval(k);clearTimeout(timer);resolve();}},20);const timer=setTimeout(()=>{clearInterval(k);reject(Error('Failed page did not retry'));},10000);}),old);
   assert.ok(await counts()>=n+2);
  }
  // Test every selector against the real renderer, with a small 200-row fixture to avoid date overflow.
  await page.goto(root+'__central-fixture');await f.locator('#status[data-central-rows]').waitFor({timeout:15000});
  const timings={};for(const target of await f.locator('#resolution option').evaluateAll(o=>o.map(x=>x.value))){
   const start=Date.now();await f.locator('#resolution').selectOption(target);await f.locator('#status[data-central-rows]').waitFor({timeout:15000});timings[target]=Date.now()-start;
  }
  await f.getByRole('textbox',{name:'Historical instrument'}).fill('EURUSD');await f.getByRole('textbox',{name:'Historical instrument'}).press('Tab');await f.locator('#status[data-central-rows]').waitFor({timeout:15000});await page.waitForFunction(()=>window.calls.some(x=>x.q?.symbol==='EURUSD'));
  await f.locator('#history-theme').click();assert.equal(await f.locator('body').getAttribute('data-theme'),'dark');
  if(mobile&&engine==='chromium'){const b=await f.locator('#chart').boundingBox();await page.touchscreen.tap(b.x+b.width/2,b.y+b.height/2);}
  await page.evaluate(()=>window.dispose());assert.equal(await page.locator('iframe').count(),0);
  if(cdp)await cdp.send('HeapProfiler.collectGarbage');const afterDispose=await metric(cdp);
  assert.deepEqual(errors,[]);
  console.log('CENTRAL_ACTIVE_INTERACTION_PASS',JSON.stringify({fixtureOnly:true,engine,browser:browser.version(),viewport:mobile?'mobile-emulation':tablet?'tablet-viewport':'desktop',cpu:os.cpus()[0]?.model,accessibleFixtureRows:1000000,backwardPages:18,forwardPages:6,initialMs,frames:sorted.length,medianMs:q(.5),p95Ms:q(.95),maxMs:sorted.at(-1),meanMs:mean,estimatedFPS:1000/mean,over25ms:sorted.filter(x=>x>25).length,over25msFraction:sorted.filter(x=>x>25).length/sorted.length,longTaskCount:sampled.longTasks.length,longTaskMaxMs:Math.max(0,...sampled.longTasks),crosshairEvents:sampled.crosshair,pageNavigationP95Ms:nav.slice().sort((a,b)=>a-b)[Math.floor((nav.length-1)*.95)],pageNavigationMaxMs:Math.max(...nav),cached,bytes,rendered,beforeMemory,memoryAfter,afterDispose,timeframeSwitchMs:timings,rateLimitRetry:true,unavailableRetry:true,disposal:true}));
 }
}finally{await browser.close();}
