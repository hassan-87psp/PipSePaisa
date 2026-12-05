import test from 'node:test';
import assert from 'node:assert/strict';
import '../../advanced-chart-preview/chart-core.js';
const {normalizeChartCandle,normalizeChartCandles,drawChartGeometry}=globalThis.PSPChartCore;
const row={openTime:1704067200000,open:10,high:12,low:9,close:11};
test('shared chart normalization preserves OHLC and rejects invalid or unordered candles',()=>{
 assert.deepEqual(normalizeChartCandle(row),{time:1704067200,open:10,high:12,low:9,close:11});
 assert.throws(()=>normalizeChartCandle({...row,high:8}),/Invalid OHLC/);
 assert.throws(()=>normalizeChartCandles([row,row]),/chronological/);
 assert.throws(()=>normalizeChartCandles([{...row,openTime:row.openTime+60000},row]),/chronological/);
});
test('shared drawing geometry renders four types without mutating stored anchors',()=>{
 const calls=[],ctx={beginPath(){},moveTo(...v){calls.push(['move',...v]);},lineTo(...v){calls.push(['line',...v]);},stroke(){},fillRect(...v){calls.push(['fill',...v]);},strokeRect(...v){calls.push(['rect',...v]);},fillText(...v){calls.push(['text',...v]);}};
 const a={time:1,price:10},b={time:2,price:20},rows=['horizontal','trendline','rectangle','fibonacci'].map(kind=>({kind,color:'#123456',points:kind==='horizontal'?[a]:[a,b]}));
 const before=JSON.stringify(rows);drawChartGeometry(ctx,rows,p=>({x:p.time*10,y:p.price}),100,.12);
 assert.deepEqual(calls.filter(x=>x[0]==='line').length,9);
 assert.equal(calls.filter(x=>x[0]==='text').length,7);assert.equal(calls.filter(x=>x[0]==='rect').length,1);
 assert.equal(ctx.globalAlpha,1);assert.equal(JSON.stringify(rows),before);
});
