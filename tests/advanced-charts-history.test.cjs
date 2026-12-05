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
