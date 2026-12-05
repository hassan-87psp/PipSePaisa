const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('advanced-chart-preview/preview.js','utf8');
const start=source.indexOf('const {intervals,durations,historyCaps,'),end=source.indexOf('// Controllable chart adapter.',start);
assert.ok(start>=0&&end>start);
const {normalizeHistory,reconcileHistory,createIncrementalEngine,applyTick,createBiquoteFeed}=vm.runInNewContext(fs.readFileSync('advanced-chart-preview/biquote-core.js','utf8')+'\n'+source.slice(start,end)+';({normalizeHistory,reconcileHistory,createIncrementalEngine,applyTick,createBiquoteFeed})',{URLSearchParams,AbortController,AbortSignal,fetch,Date});
const t=Date.parse('2026-12-04T12:00:00Z');
const raw=(at,open=false,close=3701)=>({openTime:new Date(at).toISOString(),open:3700,high:3705,low:3699,close,tickVolume:10,isOpen:open});
function historyHasGap(rows,resolution,time){const engine=createIncrementalEngine({symbol:'XAUUSD',resolution});try{engine.replace(rows);return engine.gap(time);}finally{engine.dispose();}}
const norm=rows=>Array.from(normalizeHistory(rows,'1m',t+600000));
test('provider windows are sorted, deduplicated, validated and do not invent gaps',()=>{
 const result=norm([raw(t+180000),raw(t),raw(t,true,3702),raw(t+60000000)]);
 assert.equal(result.length,2);assert.equal(result[0].isOpen,false);assert.equal(result[1].openTime,t+180000);
 assert.throws(()=>normalizeHistory([{...raw(t),high:1}],'1m',t),/Invalid provider OHLC/);
});
test('old history cannot overwrite current observed price, provider closed candles can reconcile',()=>{
 const history=norm([raw(t),raw(t+60000,true)]);
 const live=applyTick(history[1],{time:t+70000,mid:3708},'1');
 assert.equal(live.partial,true);
 const merged=reconcileHistory([history[0],live],history,'1');
 assert.equal(merged.at(-1).close,3708);assert.equal(merged.at(-1).high,3708);
 const canonical=norm([raw(t+60000,false,3703)]);
 const corrected=reconcileHistory(merged,canonical,'1');
 assert.equal(corrected.at(-1).close,3703);assert.notEqual(corrected.at(-1).partial,true);
 assert.equal(applyTick(corrected.at(-1),{time:t+70000,mid:9999},'1'),corrected.at(-1));
});
test('missing recent provider history is explicitly detected; no fake bars',()=>{
 const rows=norm([raw(t)]);
 const tick=applyTick(rows[0],{time:t+300000,mid:3710},'1');
 assert.equal(tick.openTime,t+300000);
 assert.equal(historyHasGap([...rows,tick],'1',t+300000),true);
 assert.equal(historyHasGap(norm([raw(t+240000)]),'1',t+300000),false);
 assert.equal(reconcileHistory([...rows,tick],rows,'1').length,2);
});
test('requests honor all seven documented rolling history caps',async()=>{
 const cases={'1':['1m',300],'5':['5m',288],'15':['15m',192],'30':['30m',192],'60':['1h',168],'240':['4h',180],'D':['1d',500]};
 for(const [resolution,[interval,cap]] of Object.entries(cases)){
  let url;
  const feed=createBiquoteFeed({fetcher:async u=>{url=new URL(u);return {ok:true,json:async()=>({symbol:'XAUUSD',interval,bars:[raw(Math.floor(t/({'1':60000,'5':300000,'15':900000,'30':1800000,'60':3600000,'240':14400000,'D':86400000}[resolution]))*({'1':60000,'5':300000,'15':900000,'30':1800000,'60':3600000,'240':14400000,'D':86400000}[resolution]))]})};}});
  await feed.candles('XAUUSD',resolution,1000);
  assert.equal(url.searchParams.get('limit'),String(cap));assert.equal(url.searchParams.get('interval'),interval);
 }
});

const catalogueCore=vm.runInNewContext(fs.readFileSync('advanced-chart-preview/biquote-core.js','utf8')+'\n;PSPBiquoteCore',{AbortController,AbortSignal,URLSearchParams,fetch,Date});
const catalogueRow=(symbol,type='forex',description=symbol)=>({symbol,type,description,provider:'biquote',providerSymbol:symbol,instrument:'BIQUOTE:'+symbol});
test('catalogue rejects malformed, empty and duplicate discovery without silently dropping records',()=>{
 assert.throws(()=>catalogueCore.validateCatalogue([]),/Invalid/);
 assert.throws(()=>catalogueCore.validateCatalogue([{name:'EURUSD'},{name:'EURUSD'}]),/duplicate/);
 assert.throws(()=>catalogueCore.validateCatalogue([{name:'bad symbol'}]),/Invalid/);
 assert.equal(catalogueCore.validateCatalogue([{name:'XAUUSD',type:'metals'}])[0].symbol,'XAUUSD');
});
test('catalogue classifies provider-labelled instruments without merging contract or quote aliases',async()=>{
 const reg=catalogueCore.createInstrumentCatalogue({load:async()=>[catalogueRow('EURUSD'),catalogueRow('USDJPY'),catalogueRow('EURGBP'),catalogueRow('USDCNH'),catalogueRow('USDCNY'),catalogueRow('BTCUSD','crypto'),catalogueRow('BTCUSDT','crypto'),catalogueRow('XAUUSD','metals','Gold'),catalogueRow('XAUUSD.F','unknown')]});
 await reg.refresh();
 assert.equal(reg.search('eur/usd')[0].symbol,'EURUSD');
 assert.equal(reg.search('gold','metals')[0].symbol,'XAUUSD');
 assert.equal(reg.get('USDJPY').category,'forex-majors');
 assert.equal(reg.get('EURGBP').category,'forex-crosses');
 assert.equal(reg.get('USDCNH').category,'forex-exotics');
 assert.notEqual(reg.get('USDCNH').id,reg.get('USDCNY').id);
 assert.notEqual(reg.get('BTCUSD').id,reg.get('BTCUSDT').id);
 assert.equal(reg.get('XAUUSD.F').category,'other');
 assert.equal(reg.get('XAUUSD').pricePrecision,null);
 assert.equal(reg.get('XAUUSD').streamingAvailable,null);
 assert.equal(reg.get('XAUUSD').contractType,null);
 reg.dispose();
});
test('catalogue refresh is coalesced and bounded; invalid refresh preserves previous verified snapshot',async()=>{
 let clock=1000,calls=0,rows=[catalogueRow('XAUUSD','metals')];
 const reg=catalogueCore.createInstrumentCatalogue({clock:()=>clock,load:async()=>{calls++;return rows;}});
 await Promise.all([reg.refresh(),reg.refresh()]);await reg.refresh();assert.equal(calls,1);
 clock+=60000;rows=[catalogueRow('XAUUSD'),catalogueRow('XAUUSD')];
 await assert.rejects(reg.refresh(),/Invalid catalogue identity/);assert.equal(reg.get('XAUUSD').category,'metals');
 clock+=60000;rows=[catalogueRow('EURUSD')];await reg.refresh();
 assert.equal(reg.get('XAUUSD'),null);assert.equal(reg.snapshot().removed[0],'XAUUSD');assert.equal(reg.snapshot().listed,1);
 reg.dispose();await assert.rejects(reg.refresh(),/disposed/);
});
test('catalogue disposal aborts pending discovery and rejects foreign provider identities',async()=>{
 let release;
 const reg=catalogueCore.createInstrumentCatalogue({load:signal=>new Promise(resolve=>{release=()=>{assert.ok(signal.aborted);resolve([catalogueRow('EURUSD')]);};})});
 const pending=reg.refresh();reg.dispose();release();await assert.rejects(pending,/cancelled/);
 const foreign=catalogueCore.createInstrumentCatalogue({load:async()=>[{...catalogueRow('EURUSD'),provider:'other'}]});
 await assert.rejects(foreign.refresh(),/identity/);assert.equal(foreign.snapshot().listed,0);foreign.dispose();
});

test('recent catalogue uses documented picker endpoint while active discovery remains separate',async()=>{
 const urls=[];const rest=catalogueCore.createBiquoteRest({fetcher:async url=>{urls.push(url);return {ok:true,json:async()=>[{name:'XAUUSD',type:'Commodity',source:'ScoreCM.com',exchange:'Forex',isActive:true}]};}});
 const recent=await rest.active(undefined,{recent:true});const active=await rest.active();
 assert.ok(urls[0].endsWith('/api/symbols?quotedWithinDays=7'));assert.ok(urls[1].endsWith('/api/active'));
 assert.equal(recent[0].recentlyQuoted,true);assert.equal(active[0].recentlyQuoted,null);
 assert.equal(recent[0].brokerActive,true);assert.equal(recent[0].upstreamSource,'ScoreCM.com');
 assert.equal(catalogueCore.catalogueCategory('XAUUSD','Commodity'),'metals');
 assert.equal(catalogueCore.catalogueCategory('XAGUSD','Commodity'),'metals');
 const reg=catalogueCore.createInstrumentCatalogue({load:async()=>[catalogueRow('USDJPY'),catalogueRow('EURUSD'),{...catalogueRow('XAUUSD','Commodity'),brokerActive:false,recentlyQuoted:true}]});
 await reg.refresh();assert.equal(reg.get('USDJPY').pipConvention,0.01);assert.equal(reg.get('EURUSD').pipConvention,0.0001);
 assert.equal(reg.get('XAUUSD').brokerActive,false);assert.equal(reg.get('XAUUSD').recentlyQuoted,true);assert.equal(reg.get('XAUUSD').quoteAvailable,null);
 reg.dispose();
});

test('display scale retains genuine small prices and JPY fractional quotes without inventing tick sizes',()=>{
 assert.equal(catalogueCore.observedDisplayPrecision([1950.12,1950.1]),2);
 assert.equal(catalogueCore.observedDisplayPrecision([1.08342,1.08341]),5);
 assert.equal(catalogueCore.observedDisplayPrecision([151.123,151.12]),3);
 assert.equal(catalogueCore.observedDisplayPrecision([0.000003495]),9);
 assert.equal(catalogueCore.observedDisplayPrecision([0.1+0.2]),2);
 assert.equal(catalogueCore.observedDisplayPrecision([NaN,-1,0]),2);
 assert.equal(catalogueCore.observedDisplayPrecision([1.1],5),5);
});
test('exotic pip increment remains unknown instead of applying the major-pair convention blindly',async()=>{
 const reg=catalogueCore.createInstrumentCatalogue({load:async()=>[catalogueRow('USDCNH'),catalogueRow('USDJPY'),catalogueRow('EURGBP')]});
 await reg.refresh();assert.equal(reg.get('USDCNH').pipConvention,null);assert.equal(reg.get('USDJPY').pipConvention,0.01);
 assert.equal(reg.get('EURGBP').pipConvention,0.0001);assert.equal(reg.get('USDJPY').minimumIncrement,null);reg.dispose();
});

test('exact provider symbol detail validates independently of display precision',()=>{
 const raw={name:'XAUUSD',description:'Gold / US Dollar',type:'Commodity',source:'ScoreCM.com',exchange:'OTC',digits:2,tickSize:0.01,contractSize:100,currency:'USD',hasData:true,isActive:true};
 const result=catalogueCore.normalizeInstrumentMetadata(raw,'XAUUSD');
 assert.equal(result.pricePrecision,2);assert.equal(result.minimumIncrement,0.01);assert.equal(result.reportedContractSize,100);assert.equal(result.contractType,null);
 assert.throws(()=>catalogueCore.normalizeInstrumentMetadata({...raw,name:'XAGUSD'},'XAUUSD'),/identity/);
 const invalid=catalogueCore.normalizeInstrumentMetadata({...raw,digits:99,tickSize:-1},'XAUUSD');
 assert.equal(invalid.pricePrecision,null);assert.equal(invalid.minimumIncrement,null);
});
test('selected instrument details traverse existing eligible router and are cached with exact provider identity',async()=>{
 let calls=0;const router=createBiquoteFeed({fetcher:async url=>{const u=new URL(url);calls++;
 const data=u.pathname==='/api/symbols'? [{name:'XAUUSD',description:'Gold',type:'Commodity',source:'ScoreCM.com',isActive:true}]:{name:'XAUUSD',description:'Gold',type:'Commodity',source:'ScoreCM.com',digits:2,tickSize:0.01,contractSize:100,exchange:'OTC'};
 return {ok:true,json:async()=>data};}});
 const reg=catalogueCore.createInstrumentCatalogue({load:s=>router.active(s,{recent:true}),loadMetadata:(symbol,s)=>router.metadata(symbol,s)});
 await reg.refresh();const detail=await reg.enrich('XAUUSD');assert.equal(detail.pricePrecision,2);assert.equal(detail.minimumIncrement,0.01);assert.equal(detail.metadataSource,'biquote-symbol-detail');
 await reg.enrich('XAUUSD');assert.equal(calls,2);await assert.rejects(reg.enrich('XAGUSD'),/unavailable/);reg.dispose();await router.dispose();
});
test('foreign or obsolete detail does not corrupt catalogue entry',async()=>{
 let release;
 const reg=catalogueCore.createInstrumentCatalogue({load:async()=>[{...catalogueRow('XAUUSD','Commodity'),upstreamSource:'A'}],loadMetadata:()=>new Promise(resolve=>{release=resolve;})});
 await reg.refresh();const pending=reg.enrich('XAUUSD');release({...catalogueRow('XAUUSD','Commodity'),upstreamSource:'B',pricePrecision:2});await assert.rejects(pending,/mismatch/);assert.equal(reg.get('XAUUSD').pricePrecision,null);reg.dispose();
});
