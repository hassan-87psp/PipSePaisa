import test from 'node:test';
import assert from 'node:assert/strict';
import {PineTS} from 'pinets';
import {normalizePineOutput,validatePineOutput} from './pine-output.mjs';
const candles=Array.from({length:24},(_,i)=>({openTime:1704067200000+i*60000,closeTime:1704067259999+i*60000,open:100+i,high:102+i,low:99+i,close:101+i,volume:100}));
const run=async body=>normalizePineOutput((await new PineTS(candles).run('//@version=6\nindicator("Synthetic fixture", overlay=true)\n'+body)).plots,candles);
test('native line, box and label output preserves actual calculated anchors and zone colors',async()=>{
 const out=await run('if barstate.islast\n    line.new(bar_index-4, low[4], bar_index, high, color=color.red, width=2)\n    box.new(bar_index-4, high, bar_index, low[4], bgcolor=color.new(color.red,80), border_color=color.red)\n    label.new(bar_index, high, "Synthetic Sell",color=color.red,textcolor=color.white)');
 const objects=out.flatMap(x=>x.objects||[]),line=objects.find(x=>x.kind==='line'),box=objects.find(x=>x.kind==='box'),label=objects.find(x=>x.kind==='label');
 assert.deepEqual([line.x1,line.y1,line.x2,line.y2,line.width],[19,118,23,125,2]);
 assert.deepEqual([box.left,box.right,box.top,box.bottom,box.fill],[19,23,125,118,'#F2364533']);
 assert.deepEqual([label.x,label.y,label.text],[23,125,'Synthetic Sell']);
 assert.deepEqual(validatePineOutput(out,candles),out);
 assert.throws(()=>validatePineOutput([{kind:'graphics',title:'bad',objects:[{...line,color:'url(https://example.test)'}]}],candles),/Invalid/);
});
test('native bar time anchors, signals and missing plot values',async()=>{
 const out=await run('if barstate.islast\n    line.new(time[4], low[4], time, high, xloc=xloc.bar_time, extend=extend.right)\nplotshape(close>open,title="Signal",style=shape.triangleup,location=location.belowbar,color=color.green)\nplot(bar_index%2==0?close:na,"Gaps",style=plot.style_linebr)');
 const line=out.flatMap(p=>p.objects||[])[0];
 assert.equal(line.xloc,'bt');assert.equal(line.x1,candles[19].openTime);assert.equal(line.extend,'r');
 const markers=out.find(p=>p.kind==='markers').markers;assert.equal(markers.length,24);assert.equal(markers[0].position,'belowBar');
 assert.equal(out.find(p=>p.title==='Gaps').points[1].value,null);
});
test('filled plots retain actual paired values, transparency and gaps',async()=>{
 const out=await run('a=plot(bar_index%2==0?high:na,"Upper")\nb=plot(low,"Lower")\nfill(a,b,color=color.new(color.red,80))');
 const band=out.find(p=>p.kind==='fill').bands;
 assert.equal(band[0].upper,102);assert.equal(band[0].lower,99);assert.equal(band[0].color,'#F2364533');
 assert.equal(band[1].upper,null);
 assert.deepEqual(validatePineOutput(out,candles),out);
});
test('dynamic plot colors are retained per candle',async()=>{
 const out=await run('plot(close,"Dynamic",color=bar_index%2==0?color.red:color.green)');
 assert.equal(out.find(p=>p.title==='Dynamic').points[0].color,'#F23645');
 assert.equal(out.find(p=>p.title==='Dynamic').points[1].color,'#4CAF50');
});

test('native table cells, position changes and clear operations retain actual runtime state',async()=>{
 const out=await run('var t=table.new(position.top_right,2,2,bgcolor=color.white)\nif barstate.islast\n    table.cell(t,0,0,"Old")\n    table.clear(t,0,0,1,1)\n    table.cell(t,1,1,str.tostring(close),text_color=color.white,bgcolor=color.red,text_size=size.small)\n    table.set_position(t,position.bottom_left)');
 const table=out.find(x=>x.kind==='tables').tables[0];
 assert.equal(table.position,'bottom_left');assert.equal(table.cells[0][0],null);assert.equal(table.cells[1][1].text,'124');assert.equal(table.cells[1][1].bg,'#F23645');assert.deepEqual(validatePineOutput(out,candles),out);
});
test('native barcolor preserves candle colors',async()=>{
 const out=await run('barcolor(close>open?color.green:color.red)');
 assert.equal(out.find(x=>x.kind==='candle-colors').colors[0].color,'#4CAF50');
});

test('native line width survives normalization and explicit invalid widths reject',async()=>{
 const out=await run('plot(close,"Wide",linewidth=4,color=color.green)');
 const line=out.find(p=>p.title==='Wide');assert.equal(line.lineWidth,4);
 assert.equal(validatePineOutput(out,candles)[0].lineWidth,4);
 assert.throws(()=>validatePineOutput([{...line,lineWidth:20}],candles),/Invalid/);
});
