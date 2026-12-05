import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import vm from 'node:vm';
// Deterministic provider candle acceptance uses the actual production functions.
const source=await readFile('advanced-chart-preview/preview.js','utf8');
const context=vm.createContext({fetch,AbortController,AbortSignal,URLSearchParams,setTimeout,clearTimeout,console});
vm.runInContext(await readFile('advanced-chart-preview/biquote-core.js','utf8'),context);
const core=source.slice(source.indexOf('const {intervals,durations,historyCaps,'),source.indexOf('// Controllable chart adapter'));
const {createBiquoteFeed,reconcileClosedCandle,reconcileHistory}=vm.runInContext(core+'\n;({createBiquoteFeed,reconcileClosedCandle,reconcileHistory})',context);
const clock=Date.parse('2026-12-04T15:31:15Z'), calls=[], handlers=new Map();
const connection={on:(name,fn)=>handlers.set(name,fn),onclose:()=>{},start:async()=>{},invoke:async(...args)=>{calls.push(args);},stop:async()=>{}};
class HubConnectionBuilder{withUrl(){return this;}build(){return connection;}}
const feed=createBiquoteFeed({signalR:{HubConnectionBuilder},clock:()=>clock});
const events=[];const stop=await feed.subscribe('XAUUSD',{resolution:'1',onTick:()=>{},onCandle:c=>events.push(c)});
assert.equal(calls[1][0],'SubscribeCandles');assert.equal(calls[1][1][0],'XAUUSD');assert.equal(calls[1][2],'1m');
const raw={symbol:'XAUUSD',interval:'1m',openTime:'2026-12-04T15:30:00Z',open:2000,high:2010,low:1990,close:2005,tickVolume:10};
const receive=handlers.get('ReceiveCandle');
receive({...raw,symbol:'EURUSD'});receive({...raw,interval:'5m'});receive({...raw,openTime:'2026-12-04T15:32:00Z'});receive({...raw,high:1980});assert.equal(events.length,0);
receive(raw);assert.equal(events.length,1);assert.equal(events[0].providerClosed,true);assert.equal(events[0].isOpen,false);
const next={...events[0],openTime:events[0].openTime+60000,closeTime:events[0].closeTime+60000,close:2008,isOpen:true,providerClosed:false,partial:true};
const rows=reconcileClosedCandle([{...events[0],close:2001,providerClosed:false,partial:true},next],events[0],'1');
assert.equal(rows.length,2);assert.equal(rows[0].close,2005);assert.equal(rows[1].close,2008);
const restored=reconcileHistory(rows,[{...events[0],close:2001,providerClosed:false}], '1');assert.equal(restored[0].close,2005);
await stop();receive(raw);assert.equal(events.length,1);
const stop2=await feed.subscribe('XAUUSD',{resolution:'1',onTick:()=>{},onCandle:c=>events.push(c)});assert.equal(calls.filter(c=>c[0]==='SubscribeCandles').length,2);await stop2();
console.log('PASS completed provider candle validation, reconciliation, stale history protection and resubscription');
// Verify session drawing semantics using the exact production implementation.
const drawingCore=source.slice(source.indexOf('function createDrawingSession(){'),source.indexOf('function mountSessionDrawings('));
const drawing=vm.runInContext(drawingCore+'\n;createDrawingSession()',context);
drawing.open('XAUUSD','1');drawing.select('trendline');
assert.equal(drawing.add({time:100,price:2000}),false);
assert.equal(drawing.add({time:160,price:2010}),true);
assert.equal(drawing.rows().length,1);assert.equal(drawing.rows()[0].kind,'trendline');
drawing.select('rectangle');drawing.add({time:100,price:2000});drawing.cancel();
assert.equal(drawing.rows().length,1);
drawing.select('horizontal');assert.equal(drawing.add({time:100,price:NaN}),false);
assert.equal(drawing.add({time:100,price:1990}),true);
drawing.open('EURUSD','1');assert.equal(drawing.rows().length,0);
drawing.open('XAUUSD','5');assert.equal(drawing.rows().length,0);
drawing.open('XAUUSD','1');assert.equal(drawing.rows().length,2);
drawing.undo();assert.equal(drawing.rows().length,1);
drawing.select('fibonacci');drawing.add({time:100,price:2000});drawing.add({time:160,price:2020});assert.equal(drawing.rows().at(-1).kind,'fibonacci');
console.log('PASS drawing selection, cancellation, undo and symbol/timeframe isolation');
// Step 08 focused actual recent catalogue probe; never treat listing as live-stream acceptance.
const catalogueFeed=createBiquoteFeed({});
const catalogue=vm.runInContext('PSPBiquoteCore.createInstrumentCatalogue',context)({load:signal=>catalogueFeed.active(signal,{recent:true})});
const discoveryStart=performance.now();await catalogue.refresh();const discoveryMs=performance.now()-discoveryStart;
const allCatalogue=catalogue.search(),categories={};
for(const entry of allCatalogue)categories[entry.category]=(categories[entry.category]||0)+1;
const lookupStart=performance.now();for(const entry of allCatalogue)assert.equal(catalogue.get(entry.symbol).id,entry.id);
const lookupMs=performance.now()-lookupStart;
const searchStart=performance.now();const goldMatches=catalogue.search('XAUUSD');const searchMs=performance.now()-searchStart;
assert.ok(goldMatches.some(x=>x.symbol==='XAUUSD'),'Gold missing from recent catalogue');
console.log('STEP08 ACTUAL CATALOGUE',JSON.stringify({snapshot:catalogue.snapshot(),categories,discoveryMs,lookupMs,searchMs,providerTypes:[...new Set(allCatalogue.map(x=>x.type))],brokerActive:allCatalogue.filter(x=>x.brokerActive===true).length,brokerInactive:allCatalogue.filter(x=>x.brokerActive===false).length,contractUnknown:allCatalogue.filter(x=>x.contractType===null).length}));
const required=['XAUUSD','XAGUSD','EURUSD','GBPUSD','USDJPY','AUDUSD','USDCAD','USDCHF','NZDUSD','BTCUSD','ETHUSD'];
const extraMajors=['AUDUSD','USDCAD','USDCHF','NZDUSD'];
const representatives=['forex-crosses','forex-exotics','indices','commodities'].map(category=>allCatalogue.find(x=>x.category===category&&x.brokerActive!==false)?.symbol).filter(Boolean);
const requiredCategorySymbols=['EURGBP','EURJPY','USDCNH','USDZAR','USTEC','US30','US500','USOIL','UKOIL'];
const prioritySymbols=[...new Set([...required,...representatives,...requiredCategorySymbols])],priorityEvidence=[];
for(const symbol of prioritySymbols){
 const entry=catalogue.get(symbol);
 if(!entry||entry.brokerActive===false){priorityEvidence.push({symbol,listing:'unavailable'});continue;}
 const evidence={symbol,listing:'recent',type:entry.type,description:entry.description,upstreamSource:entry.upstreamSource,contractType:entry.contractType,history:{},quote:null};
 try{const q=await catalogueFeed.latest(symbol,AbortSignal.timeout(10000),{allowStale:true});assert.equal(q.providerSymbol,symbol);evidence.quote={state:q.marketState??null,priceBasis:q.priceBasis,provider:q.provider,available:true};}catch(error){evidence.quote={available:false,error:error.message};}
 for(const resolution of extraMajors.includes(symbol)?['1','5','15','30','60','240','D']:['1']){
  try{const bars=await catalogueFeed.candles(symbol,resolution,20,AbortSignal.timeout(10000));assert.ok(bars.length);assert.ok(bars.every((b,i)=>b.providerSymbol===symbol&&b.low>0&&b.high>=Math.max(b.open,b.close)&&b.low<=Math.min(b.open,b.close)&&(i===0||b.openTime>bars[i-1].openTime)));evidence.history[resolution]={available:true,bars:bars.length};}catch(error){evidence.history[resolution]={available:false,error:error.message};}
 }
 priorityEvidence.push(evidence);
}
console.log('STEP08 ACTUAL PRIORITY EVIDENCE',JSON.stringify(priorityEvidence));
for(const symbol of [...required,...requiredCategorySymbols]){
 const evidence=priorityEvidence.find(e=>e.symbol===symbol);
 assert.ok(evidence?.quote?.available&&evidence?.history?.['1']?.available,'Missing actual quote/M1 evidence: '+symbol);
}
catalogue.dispose();await catalogueFeed.dispose();
// Keep real streaming assertions, choosing a currently open instrument.
const goldResponse=await fetch('https://biquote.io/api/XAUUSD',{signal:AbortSignal.timeout(15000)});
assert.ok(goldResponse.ok,'Gold market-state endpoint unavailable');
const goldQuote=await goldResponse.json();
const goldClosed=String(goldQuote.marketState).toLowerCase()==='closed';
const liveSymbol=goldClosed?'BTCUSD':'XAUUSD';
if(goldClosed)console.log('Gold market closed; live transport acceptance uses BTCUSD. Gold moving-price acceptance not repeated during closure.');
// Real original TradingView integration from the application (not a fake widget).
const originalApp=await readFile('user-app-core-v29.js','utf8');
const originalStart=originalApp.indexOf('  // ============ TRADINGVIEW CHART ============'),originalEnd=originalApp.indexOf('  // ============ SMART ZONE ANALYSIS',originalStart);
assert.ok(originalStart>=0&&originalEnd>originalStart);
const originalScript="let currentTheme='light';\n"+originalApp.slice(originalStart,originalEnd)+"\nloadChart();";
const server=createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,'http://localhost').pathname;
  if(path==='/original-widget/'){
   res.setHeader('Content-Type','text/html');
   return res.end('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/original-chart.css"><style>body{margin:0}.content{padding:8px}#page-charts{display:block}#tradingview-chart{width:100%}</style><main class="content"><section id="page-charts" class="active"><div class="card"><div id="tradingview-chart"></div></div></section></main><script src="/original-widget.js"></script>');
  }
  if(path==='/original-widget.js'){res.setHeader('Content-Type','application/javascript');return res.end(originalScript);}
  if(path==='/original-chart.css'){res.setHeader('Content-Type','text/css');return res.end(await readFile('psp-performance-v220.css'));}
  if(path==='/'){res.setHeader('Content-Type','text/html');return res.end('<iframe title="Advanced" sandbox="allow-scripts" src="/advanced-chart-preview/" style="width:100%;height:700px"></iframe>');}
  if(['/advanced-chart-preview/','/advanced-chart-preview/preview.js','/advanced-chart-preview/drawing-client.js','/advanced-chart-preview/biquote-core.js','/advanced-chart-preview/chart-core.js'].includes(path)){
   res.setHeader('Content-Type',path.endsWith('.js')?'application/javascript':'text/html');
   return res.end(await readFile(path.endsWith('.js')?path.slice(1):'advanced-chart-preview/index.html'));
  }res.statusCode=404;res.end();
 }catch(e){res.statusCode=500;res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch({headless:true});
 const page=await browser.newPage({timezoneId:'Asia/Kuala_Lumpur',viewport:{width:1440,height:900}});const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')console.log('Browser:',m.text());});
 const sockets=[], providerCandles=[];await page.routeWebSocket('wss://biquote.io/hubs/tick**',ws=>{const upstream=ws.connectToServer();sockets.push({ws,upstream});upstream.onMessage(message=>{for(const part of String(message).split('\x1e')){try{const event=JSON.parse(part);if(event.target?.toLowerCase()==='receivecandle')providerCandles.push(event.arguments?.[0]);}catch{}}ws.send(message);});});
 await page.goto('http://127.0.0.1:'+server.address().port);
 const frame=page.frameLocator('iframe');
 await frame.locator('#status[data-provider="biquote"]').waitFor({state:'attached',timeout:30000});
 if(goldClosed){
  await frame.locator('#status').filter({hasText:/^Market closed$/}).waitFor({timeout:30000});
  assert.equal(await frame.locator('#price').getAttribute('title'),'Last market quote (market closed)');
  console.log('PASS closed Gold is not represented as live');
  await frame.locator('#symbol').selectOption(liveSymbol);
 }
 await frame.locator('#status').filter({hasText:/^Live$/}).waitFor({timeout:60000});
 await frame.locator('#history-status[data-state="available"]').waitFor({state:'attached',timeout:30000});
 const coverage=await frame.locator('#history-status').evaluate(el=>({count:Number(el.dataset.available),limit:Number(el.dataset.limit),text:el.textContent}));assert.ok(coverage.count>0&&coverage.count<=coverage.limit);assert.equal(coverage.limit,300);assert.match(coverage.text,/bars/);console.log('PASS actual history coverage',coverage);
 // Step 8: desktop toolbar, chart fit and keyboard-accessible controls.
 assert.equal(await frame.locator('[data-resolution="1"]').getAttribute('aria-pressed'),'true');
 assert.ok(await frame.locator('[data-resolution="240"]').isVisible());
 for(const selector of ['#zoom-in','#zoom-out','#fit-chart'])await frame.locator(selector).click();
 const desktopLayout=await frame.locator('body').evaluate(el=>({width:el.scrollWidth,viewport:innerWidth,height:el.scrollHeight,viewportHeight:innerHeight,chart:document.getElementById('chart').getBoundingClientRect().height}));
 assert.ok(desktopLayout.width<=desktopLayout.viewport+1&&desktopLayout.height<=desktopLayout.viewportHeight+1&&desktopLayout.chart>400,'Chart must fit desktop without scrolling');
 console.log('PASS desktop compact chart toolbar and viewport fitting');
 await frame.locator('[data-drawing="horizontal"]').click();
 assert.equal(await frame.locator('[data-drawing="horizontal"]').getAttribute('aria-pressed'),'true');
 await frame.locator('#draw-cancel').click();
 assert.equal(await frame.locator('[data-drawing="horizontal"]').getAttribute('aria-pressed'),'false');
 await frame.locator('[data-drawing="trendline"]').click();
 const chartArea=frame.locator('#chart');await chartArea.click({position:{x:160,y:100}});
 await chartArea.click({position:{x:220,y:140}});
 assert.equal(await frame.locator('[data-drawing="trendline"]').getAttribute('aria-pressed'),'false','Two valid anchors complete drawing');
 await frame.locator('#draw-undo').click();
 console.log('PASS chart drawing toolbar and anchor interaction');
 await frame.locator('[data-drawing="rectangle"]').click();
 await chartArea.click({position:{x:180,y:130}});await chartArea.click({position:{x:300,y:220}});
 const picker=frame.locator('#draw-select');const ids=await picker.locator('option').evaluateAll(options=>options.map(x=>x.value).filter(Boolean));assert.equal(ids.length,1);
 await picker.selectOption(ids[0]);await frame.locator('#draw-text').fill('Support');await frame.locator('#draw-text').blur();
 await frame.locator('#draw-extend').selectOption('right');await frame.locator('#draw-duplicate').click();assert.equal(await picker.locator('option').count(),3);
 await frame.locator('#draw-undo').click();assert.equal(await picker.locator('option').count(),2);
 await frame.locator('#draw-redo').click();assert.equal(await picker.locator('option').count(),3);
 await frame.locator('#chart-theme').click();assert.equal(await frame.locator('body').getAttribute('data-theme'),'dark');await frame.locator('#chart-theme').click();
 await frame.locator('#record-mode').click();assert.equal(await frame.locator('.catalogue-bar').isVisible(),false);await frame.locator('#record-mode').click();
 await picker.selectOption(ids[0]);await frame.locator('#draw-delete').click();await picker.selectOption({index:1});await frame.locator('#draw-delete').click();
 console.log('PASS premium rectangle creation/style/duplicate/undo/redo, theme and recording controls');
 const first=await frame.locator('#price').innerText();assert.notEqual(first,'—');
 let changed=false;
 for(let i=0;i<60;i++){await new Promise(r=>setTimeout(r,500));const p=await frame.locator('#price').innerText();if(p!==first&&p!=='—'){changed=true;break;}}
 assert.ok(changed,'Live price must change');
 assert.ok(await frame.locator('#chart canvas').count());
 assert.deepEqual(errors,[]);
 console.log('PASS Malaysia timezone sandboxed Biquote live chart; changing prices and canvas verified');
 assert.ok(sockets.length>0,'Actual WebSocket must connect');
 const retainedSocketCount=sockets.length;
 for(const [tf,interval] of [['5','5m'],['1','1m']]){
  const history=page.waitForResponse(r=>{const u=new URL(r.url());return u.hostname==='biquote.io'&&u.pathname==='/api/'+liveSymbol+'/ohlc'&&u.searchParams.get('interval')===interval&&r.ok();},{timeout:30000});
  const previousTf=await frame.locator('#displayed-timeframe').getAttribute('data-displayed-resolution');
  if(tf==='5'){
   await page.route('https://biquote.io/api/'+liveSymbol+'/ohlc?**',async route=>{const u=new URL(route.request().url());if(u.searchParams.get('interval')==='5m')await new Promise(r=>setTimeout(r,500));await route.continue();});
  }
  await frame.locator('[data-resolution="'+tf+'"]').click();
  if(tf==='5'){assert.equal(await frame.locator('#displayed-timeframe').getAttribute('data-displayed-resolution'),previousTf,'Old candles retain their old label during cold transition');assert.ok(await frame.locator('#chart canvas').count());}
  await history;
  await frame.locator('#displayed-timeframe[data-displayed-resolution="'+tf+'"]').waitFor({timeout:30000});
  if(tf==='5')await page.unroute('https://biquote.io/api/'+liveSymbol+'/ohlc?**');
  await frame.locator('#status').filter({hasText:/^Live$/}).waitFor({timeout:30000});
  assert.equal(sockets.length,retainedSocketCount,'Same symbol timeframe switch must retain actual socket');
 }
 console.log('PASS actual same-symbol timeframe switching retains one provider socket');
 const old=sockets.at(-1),before=sockets.length;old.ws.close({code:1011,reason:'Acceptance forced disconnect'});old.upstream.close({code:1000});
 let reconnected=false;for(let i=0;i<100;i++){await new Promise(r=>setTimeout(r,500));if(sockets.length>before&&(await frame.locator('#status').innerText())==='Live'){reconnected=true;break;}}
 assert.ok(reconnected,'Actual socket replacement must restore live streaming');
 const recovered=await frame.locator('#price').innerText();let moved=false;for(let i=0;i<60;i++){await new Promise(r=>setTimeout(r,500));if((await frame.locator('#status').innerText())==='Live'&&(await frame.locator('#price').innerText())!==recovered){moved=true;break;}}assert.ok(moved,'Price must move after reconnect');console.log('PASS actual forced WebSocket disconnect and live price recovery');
 // A genuine closed M1 event may arrive only after the first tick of the next minute.
 let actualCandle=false;for(let i=0;i<190;i++){if(providerCandles.some(c=>c?.symbol===liveSymbol&&c.interval==='1m'&&Number.isFinite(c.close))){actualCandle=true;break;}await new Promise(r=>setTimeout(r,500));}
 assert.ok(actualCandle,'Provider must deliver a real closed M1 candle');console.log('PASS actual provider ReceiveCandle event',liveSymbol);
 await page.close();
 const fallback=await browser.newPage({timezoneId:'Asia/Karachi',viewport:{width:1440,height:900}});
 await fallback.route('https://biquote.io/hubs/**',route=>route.abort());
 const requestTimes=[];await fallback.route('https://biquote.io/api/'+liveSymbol,async route=>{requestTimes.push(Date.now());if(requestTimes.length===1){await route.fulfill({status:429,headers:{'access-control-allow-origin':'*','access-control-expose-headers':'Retry-After','Retry-After':'3','content-type':'application/json'},body:JSON.stringify({error:'rate_limited'})});}else await route.continue();});
 await fallback.goto('http://127.0.0.1:'+server.address().port);
 const stalled=fallback.frameLocator('iframe');
 if(goldClosed)await stalled.locator('#symbol').selectOption(liveSymbol);
 await stalled.locator('#status').filter({hasText:/Live · 1s/}).waitFor({timeout:30000});
 assert.ok(requestTimes.length>=2,'Rate-limited quote request must recover');assert.ok(requestTimes[1]-requestTimes[0]>=2900,'Must honor Retry-After before retrying');console.log('PASS HTTP 429 cooldown and genuine REST recovery');
 const firstFallback=await stalled.locator('#price').innerText();assert.notEqual(firstFallback,'—');
 let fallbackChanged=false;for(let i=0;i<60;i++){await new Promise(r=>setTimeout(r,500));const next=await stalled.locator('#price').innerText();if(next!==firstFallback&&next!=='—'){fallbackChanged=true;break;}}
 assert.ok(fallbackChanged,'Actual latest quote must change with streaming blocked');
 assert.equal(await stalled.locator('#price').getAttribute('title'),'Latest indicative quote (1s polling)');
 assert.ok(await stalled.locator('#chart canvas').count());
 await fallback.close();
 // Step 7: test every supported resolution across the six default instruments.
 const matrixSymbols=['XAUUSD','EURUSD','GBPUSD','USDJPY','XAGUSD','BTCUSD'];
 const matrixIntervals={'1':'1m','5':'5m','15':'15m','30':'30m','60':'1h','240':'4h','D':'1d'};
 const matrixFeed=createBiquoteFeed({});
 let checked=0;
 const matrixFailures=[];
 for(const symbol of matrixSymbols){
  for(const resolution of Object.keys(matrixIntervals)){
   try{
    const bars=await matrixFeed.candles(symbol,resolution,20);
    assert.ok(bars.length>0,'No history');
    assert.ok(bars.every((b,i)=>Number.isFinite(b.openTime)&&b.low>0&&b.high>=Math.max(b.open,b.close)&&b.low<=Math.min(b.open,b.close)&&(i===0||b.openTime>bars[i-1].openTime)),'Invalid or unordered history');
    checked++;console.log('PASS provider history',symbol,matrixIntervals[resolution],bars.length);
   }catch(error){matrixFailures.push(symbol+'/'+matrixIntervals[resolution]+': '+error.message);}
  }
 }
 console.log('Core history matrix',checked,'/ 42',JSON.stringify(matrixFailures));
 assert.deepEqual(matrixFailures,[],'Every default symbol/timeframe must have valid history');
 const matrixPage=await browser.newPage({timezoneId:'Asia/Kuala_Lumpur',viewport:{width:390,height:844}});
 const matrixErrors=[];matrixPage.on('pageerror',e=>matrixErrors.push(e.message));
 await matrixPage.goto('http://127.0.0.1:'+server.address().port);
 const matrixFrame=matrixPage.frameLocator('iframe');
 await matrixFrame.locator('#catalogue-status').filter({hasText:/Biquote recent catalogue/}).waitFor({timeout:30000});
 const selectorStart=performance.now();
 await matrixFrame.locator('#instrument-category').selectOption('metals');
 await matrixFrame.locator('#instrument-search').fill('silver');
 assert.equal(await matrixFrame.locator('#symbol option[value="XAGUSD"]').count(),1);
 assert.equal(await matrixFrame.locator('#symbol option[value="EURUSD"]').count(),0);
 await matrixFrame.locator('#instrument-category').selectOption('all');
 await matrixFrame.locator('#instrument-search').fill('eur/usd');
 assert.equal(await matrixFrame.locator('#symbol option[value="EURUSD"]').count(),1);
 await matrixFrame.locator('#instrument-search').fill('');
 await matrixFrame.locator('#instrument-category').selectOption('all');
 console.log('STEP08 browser actual filter/search interaction ms',performance.now()-selectorStart);
 const categoryCases={EURGBP:'forex-crosses',EURJPY:'forex-crosses',USDCNH:'forex-exotics',USDZAR:'forex-exotics',USTEC:'indices',US30:'indices',US500:'indices',USOIL:'commodities',UKOIL:'commodities'};
 const cases=[['XAUUSD','1'],['EURUSD','5'],['GBPUSD','15'],['USDJPY','30'],['XAGUSD','60'],['AUDUSD','1'],['USDCAD','1'],['USDCHF','1'],['NZDUSD','1'],...Object.keys(categoryCases).map(symbol=>[symbol,'1']),['BTCUSD','240'],['ETHUSD','1'],['BTCUSD','D']];
 for(const [symbol,resolution] of cases){
  if(categoryCases[symbol]){
   await matrixFrame.locator('#instrument-category').selectOption(categoryCases[symbol]);
   const search=matrixFrame.locator('#instrument-search');
   await search.fill('');
   await search.focus();await search.pressSequentially(symbol);
   assert.equal(await matrixFrame.locator('#symbol option[value="'+symbol+'"]').count(),1);
   assert.equal(await matrixFrame.locator('#symbol option[value="'+symbol+'"]').isDisabled(),false);
  }else{
   await matrixFrame.locator('#instrument-category').selectOption('all');
   await matrixFrame.locator('#instrument-search').fill('');
  }
  const expected=matrixIntervals[resolution];
  const response=matrixPage.waitForResponse(r=>{const u=new URL(r.url());return u.hostname==='biquote.io'&&u.pathname==='/api/'+symbol+'/ohlc'&&u.searchParams.get('interval')===expected&&r.ok();},{timeout:45000});
  // Set both values before firing a single change event to avoid obsolete intermediate requests.
  await matrixFrame.locator('#symbol').evaluate((el,values)=>{el.value=values[0];document.getElementById('resolution').value=values[1];el.dispatchEvent(new Event('change'));},[symbol,resolution]);
  const switchStart=performance.now();await response;
  await matrixFrame.locator('#price').filter({hasText:/[0-9]/}).waitFor({timeout:30000});
  assert.equal(await matrixFrame.locator('#symbol').inputValue(),symbol);
  assert.equal(await matrixFrame.locator('#resolution').inputValue(),resolution);
  if([...required,...requiredCategorySymbols].includes(symbol)){
   const detail=matrixFrame.locator('#price[data-metadata-state="verified"]');await detail.waitFor({timeout:30000});
   const precision=Number(await detail.getAttribute('data-provider-precision')),tick=Number(await detail.getAttribute('data-provider-tick-size'));
   const expectedDigits=['XAUUSD','BTCUSD','ETHUSD','USTEC','US30','US500','USOIL','UKOIL'].includes(symbol)?2:['XAGUSD','USDJPY'].includes(symbol)?3:5;
   assert.equal(precision,expectedDigits);assert.equal(tick,Number('1e-'+expectedDigits));console.log('STEP08 VERIFIED BROWSER METADATA',symbol,precision,tick);
  }
  await matrixFrame.locator('#history-status[data-state="available"]').waitFor({state:'attached',timeout:30000});
  const bars=Number(await matrixFrame.locator('#history-status').getAttribute('data-available'));const cap=Number(await matrixFrame.locator('#history-status').getAttribute('data-limit'));assert.ok(bars>0&&bars<=cap);
  assert.ok(await matrixFrame.locator('#chart canvas').count());
  console.log('PASS mobile chart symbol/timeframe switching',symbol,expected,'history ready ms',performance.now()-switchStart);
 }
 // Actual rapid catalogue switches: the final chosen instrument must own the metadata and history.
 await matrixFrame.locator('#instrument-search').fill('EURGBP');await matrixFrame.locator('#symbol').selectOption('EURGBP');
 await matrixFrame.locator('#instrument-search').fill('BTCUSD');await matrixFrame.locator('#symbol').selectOption('BTCUSD');
 await matrixFrame.locator('#price[data-metadata-state="verified"][data-provider-precision="2"]').waitFor({timeout:30000});
 await matrixFrame.locator('#history-status[data-state="available"]').waitFor({state:'attached',timeout:30000});
 assert.equal(await matrixFrame.locator('#symbol').inputValue(),'BTCUSD');
 console.log('PASS actual rapid catalogue selection final metadata/history ownership');
 assert.ok(await matrixFrame.locator('#resolution').isVisible());assert.equal(await matrixFrame.locator('[data-resolution="1"]').isVisible(),false);
 const mobileLayout=await matrixFrame.locator('body').evaluate(el=>({width:el.scrollWidth,viewport:innerWidth,height:el.scrollHeight,viewportHeight:innerHeight,chart:document.getElementById('chart').getBoundingClientRect().height}));
 assert.ok(mobileLayout.width<=mobileLayout.viewport+1&&mobileLayout.height<=mobileLayout.viewportHeight+1&&mobileLayout.chart>300,'Chart must fit mobile without scrolling');
 await matrixFrame.locator('#fit-chart').click();
 assert.deepEqual(matrixErrors,[]);await matrixPage.close();
 // Additional emulated mobile and tablet layouts; genuine history, quote and physical socket closure on navigation.
 for(const viewport of [{width:360,height:800},{width:768,height:1024}]){
  const mobile=await browser.newPage({viewport,timezoneId:'Asia/Kuala_Lumpur'});const opened=[],closed=new Set(),errors=[];mobile.on('pageerror',e=>errors.push(e.message));mobile.on('websocket',ws=>{if(ws.url().startsWith('wss://biquote.io/hubs/tick')){opened.push(ws);ws.on('close',()=>closed.add(ws));}});
  await mobile.goto('http://127.0.0.1:'+server.address().port);const f=mobile.frameLocator('iframe');if(goldClosed)await f.locator('#symbol').selectOption(liveSymbol);
  await f.locator('#status').filter({hasText:/^Live$/}).waitFor({timeout:45000});await f.locator('#history-status[data-state="available"]').waitFor({state:'attached',timeout:30000});
  const layout=await f.locator('body').evaluate(el=>({width:el.scrollWidth,viewport:innerWidth,chart:document.getElementById('chart').getBoundingClientRect().height}));assert.ok(layout.width<=layout.viewport+1&&layout.chart>300);assert.ok(opened.length>0);const liveSocket=opened.at(-1);
  await mobile.goto('about:blank');for(let i=0;i<40&&!closed.has(liveSocket);i++)await new Promise(r=>setTimeout(r,100));assert.ok(closed.has(liveSocket),'Navigation must close the live chart socket');assert.deepEqual(errors,[]);await mobile.close();console.log('PASS actual advanced chart emulated viewport and socket navigation cleanup',viewport.width);
 }
 const offline=await browser.newPage({timezoneId:'UTC'});await offline.route('https://biquote.io/hubs/**',r=>r.abort());await offline.route('https://biquote.io/api/XAUUSD',r=>r.abort());await offline.goto('http://127.0.0.1:'+server.address().port);const stale=offline.frameLocator('iframe');await stale.locator('#status').filter({hasText:/^Snapshot$/}).waitFor({timeout:20000});assert.equal(await stale.locator('#price').getAttribute('title'),'Latest candle close (not live)');console.log('PASS snapshot is not falsely labelled live');
 if(goldClosed){await offline.route('https://biquote.io/api/'+liveSymbol,r=>r.abort());await stale.locator('#symbol').selectOption(liveSymbol);await stale.locator('#status').filter({hasText:/^Snapshot$/}).waitFor({timeout:30000});}
 await offline.unroute('https://biquote.io/hubs/**');await offline.unroute('https://biquote.io/api/XAUUSD');if(goldClosed)await offline.unroute('https://biquote.io/api/'+liveSymbol);
 await offline.context().setOffline(true);await offline.context().setOffline(false);await stale.locator('#status').filter({hasText:/^Live$/}).waitFor({timeout:45000});await offline.close();console.log('PASS actual browser network restoration resumes same selected symbol');
 console.log('PASS Pakistan timezone actual changing REST quotes when streaming negotiation is blocked');
 // Use the actual embedded provider, initialization, resize, navigation re-entry and reconnect.
 // The cross-origin widget's internal drawing/price state is deliberately not read.
 for(const viewport of [{width:1440,height:900},{width:768,height:900},{width:390,height:844}]){
  const original=await browser.newPage({viewport,timezoneId:'Asia/Kuala_Lumpur'});
  await original.goto('http://127.0.0.1:'+server.address().port+'/original-widget/');
  const widget=original.locator('#tradingview-chart iframe');
  await widget.waitFor({state:'visible',timeout:30000});
  const src=await widget.getAttribute('src');assert.ok(src&&/(^|\.)tradingview\.com$/i.test(new URL(src).hostname),'Original widget must use TradingView');
  await original.waitForFunction(()=>document.getElementById('tradingview-chart').style.getPropertyValue('--psp-chart-height').endsWith('px'));
  const before=await widget.elementHandle();
  await original.evaluate(()=>loadChart());
  assert.equal(await widget.evaluate((el,prior)=>el===prior,before),true,'Same chart survives re-entry');
  const bounds=await widget.boundingBox();
  assert.ok(bounds&&bounds.width<=viewport.width+1&&bounds.height>=120&&bounds.y+bounds.height<=viewport.height+4,'Original chart fits viewport');
  await original.getByRole('button',{name:'Reconnect',exact:true}).click();
  await original.waitForFunction(prior=>{const current=document.querySelector('#tradingview-chart iframe');return current&&current!==prior;},before,{timeout:30000});
  await widget.waitFor({state:'visible',timeout:30000});
  await before.dispose();await original.close();console.log('PASS actual original TradingView embed initialization, re-entry, viewport and reconnect',viewport.width);
 }

}finally{if(browser)await browser.close();server.close();}
