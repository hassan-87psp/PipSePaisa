// Genuine public Biquote candles; synthetic indicator, no customer code.
import assert from 'node:assert/strict';
import {PineTS} from 'pinets';
import {createBiquoteFeed} from './biquote-feed.mjs';
import {createSnapshotLoader} from './snapshot-loader.mjs';
import {createSnapshotProvider} from './snapshot-provider.mjs';
const feed=createBiquoteFeed(),symbol='BTCUSD',signal=AbortSignal.timeout(60000);
const candles=await feed.candles(symbol,'5',288,signal);
// Explicit fixture metadata for BTCUSD; not a claim of broker contract specifications.
const loader=createSnapshotLoader({feed,metadata:async()=>({timezone:'UTC',session:'24x7',currency:'USD',type:'crypto',mintick:.01,pricescale:100,minmove:1,pointvalue:1})});
const snapshot=await loader.load({symbol,chartResolution:'5',candles,resolutions:['60'],minBars:20,signal});
const {provider,chartTf}=createSnapshotProvider({...snapshot,candles});
const pine=new PineTS(provider,symbol,chartTf,candles.length);
const {plots}=await pine.run('//@version=6\nindicator("Public data MTF fixture",overlay=true)\nplot(request.security(syminfo.tickerid,"60",close,lookahead=barmerge.lookahead_off),"HTF")');
const values=plots.HTF.data.filter(p=>Number.isFinite(p.value));
assert.ok(values.length>0,'No higher-timeframe values');
const actual=new Set(snapshot.history['60'].map(c=>c.close));
assert.ok(values.every(p=>actual.has(p.value)),'Higher-timeframe value not sourced from provider');
console.log('PASS genuine Biquote M5/H1 native Pine security',JSON.stringify({baseBars:candles.length,higherBars:snapshot.history['60'].length,finiteValues:values.length}));
loader.dispose();
