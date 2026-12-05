import test from 'node:test';
import assert from 'node:assert/strict';
import {PineTS} from 'pinets';
import {createSnapshotProvider} from './snapshot-provider.mjs';
const start=Date.UTC(2024,0,1);
const make=(step,n)=>Array.from({length:n},(_,i)=>({openTime:start+i*step,closeTime:start+(i+1)*step-1,open:100+i,high:102+i,low:99+i,close:101+i,volume:100}));
const candles=make(300000,48),higher=make(3600000,4);
const config={symbol:'TEST',chartResolution:'5',candles,history:{'60':higher},symbolInfo:{timezone:'UTC',session:'24x7',currency:'USD',type:'crypto',mintick:.01,pricescale:100,minmove:1,pointvalue:1}};
test('offline provider returns exact supplied windows and refuses unavailable contexts',async()=>{
 const {provider}=createSnapshotProvider(config);
 assert.deepEqual(await provider.getMarketData('TEST','1h',2),higher.slice(-2));
 assert.deepEqual(await provider.getMarketData('TEST','5',undefined,start,start+300000),candles.slice(0,2));
 await assert.rejects(provider.getMarketData('OTHER','5'),/symbol unavailable/);
 await assert.rejects(provider.getMarketData('TEST','W'),/timeframe unavailable/);
 assert.throws(()=>createSnapshotProvider({...config,history:{'60':[higher[1],higher[0]]}}),/Invalid snapshot candle/);
 assert.throws(()=>createSnapshotProvider({...config,history:{'5m':candles}}),/Duplicate/);
});
test('native Pine security uses supplied higher-timeframe candles without network',async()=>{
 const {provider,chartTf}=createSnapshotProvider(config);
 const pine=new PineTS(provider,'TEST',chartTf,candles.length);
 const {plots}=await pine.run('//@version=6\nindicator("MTF fixture",overlay=true)\nplot(request.security(syminfo.tickerid,"60",close,lookahead=barmerge.lookahead_off),"HTF")');
 const rows=plots.HTF.data;
 assert.equal(rows.length,candles.length);
 assert.equal(rows.at(-1).value,higher.at(-1).close);
 // First completed hourly candle must not expose the final hourly close.
 assert.equal(rows[11].value,higher[0].close);
 assert.ok(rows.slice(0,11).every(p=>!Number.isFinite(p.value)||p.value<=higher[0].close));
 console.log('PASS native request.security with bounded offline provider');
});

test('native Pine constant and input timeframe calculations use exact supplied hourly close',async()=>{
 const {Indicator}=await import('pinets');
 const {discoverPineDependencies}=await import('./pine-dependencies.mjs');
 const source='//@version=6\nindicator("Input timeframe",overlay=true)\nconst string TF = "60"\nchosen = input.timeframe("60","Higher",options=["60","240"])\nplot(request.security(syminfo.tickerid,TF,close,lookahead=barmerge.lookahead_off),"Constant")\nplot(request.security(syminfo.tickerid,chosen,close,lookahead=barmerge.lookahead_off),"Input")';
 assert.deepEqual(discoverPineDependencies({source,resolution:'5'}).resolutions,['60']);
 const {provider,chartTf}=createSnapshotProvider(config);
 const {plots}=await new PineTS(provider,'TEST',chartTf,candles.length).run(new Indicator(source,{Higher:'60'}));
 for(const name of ['Constant','Input']){assert.equal(plots[name].data.at(-1).value,104);assert.equal(plots[name].data[11].value,101);}
});
