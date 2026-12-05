// Synthetic scripts only. Node Pine execution + genuine Chromium rendering.
// No provider network traffic, customer code, production capacity claim, or credentials.
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {chromium} from 'playwright';
import {build} from 'esbuild';
import {PineTS} from 'pinets';
import {normalizePineOutput} from './pine-output.mjs';
import {createSnapshotProvider} from './snapshot-provider.mjs';
const bundle=await build({entryPoints:['chart-adapter.mjs'],bundle:true,write:false,format:'iife',globalName:'PSPChart',platform:'browser'});
const start=1704067200000;
const candles=Array.from({length:240},(_,i)=>({openTime:start+i*60000,closeTime:start+(i+1)*60000-1,open:100+i/10,high:102+i/10,low:99+i/10,close:101+i/10,volume:100}));
const higher=Array.from({length:4},(_,i)=>{const chunk=candles.slice(i*60,(i+1)*60);return {openTime:chunk[0].openTime,closeTime:chunk.at(-1).closeTime,open:chunk[0].open,high:Math.max(...chunk.map(c=>c.high)),low:Math.min(...chunk.map(c=>c.low)),close:chunk.at(-1).close,volume:6000};});
const meta={timezone:'UTC',session:'24x7',currency:'USD',type:'crypto',mintick:.01,pricescale:100,minmove:1,pointvalue:1};
const scripts=[
'plot(ta.sma(close,3),"SMA")',
'plot(ta.ema(close,5),"EMA")\nplot(high,"High")',
'if barstate.islast\n    line.new(bar_index-5,low[5],bar_index,high,color=color.red)\n    box.new(bar_index-5,high,bar_index,low[5],bgcolor=color.new(color.red,80),border_color=color.red)\n    label.new(bar_index-2,high[2],"Fixture",color=color.red,textcolor=color.white)',
'plot(close,"Dynamic",color=close>open?color.green:color.red)\nplotshape(close>open,title="Signal",style=shape.triangleup,location=location.belowbar,color=color.green)',
'var t=table.new(position.top_right,2,2)\nif barstate.islast\n    table.cell(t,0,0,"Fixture")\n    table.cell(t,1,1,str.tostring(close))',
'plot(request.security(syminfo.tickerid,"60",close,lookahead=barmerge.lookahead_off),"HTF")'
];
const browser=await chromium.launch({headless:true});
async function calculate(n,rows){
 const before=process.cpuUsage(),startMs=performance.now(),output=[];
 for(let i=0;i<n;i++){
  const idx=i%scripts.length,source='//@version=6\nindicator("Fixture '+i+'",overlay=true)\n'+scripts[idx];
  let pine;
  if(idx===5){const {provider,chartTf}=createSnapshotProvider({symbol:'TEST',chartResolution:'1',candles:rows,history:{'60':higher},symbolInfo:meta});pine=new PineTS(provider,'TEST',chartTf,rows.length);}
  else pine=new PineTS(rows);
  const result=normalizePineOutput((await pine.run(source)).plots,rows);assert.ok(result.length,'Missing output for fixture '+i);output.push(result);
 }
 const cpu=process.cpuUsage(before);return {output,wallMs:performance.now()-startMs,cpuMs:(cpu.user+cpu.system)/1000,rssBytes:process.memoryUsage().rss};
}
try{
 for(const count of [1,3,5,10]){
  const page=await browser.newPage({viewport:{width:1440,height:900}});let requests=0;const errors=[];page.on('request',()=>requests++);page.on('pageerror',e=>errors.push(e.message));
  await page.setContent('<div id="chart" style="width:100%;height:70vh"></div>');await page.addScriptTag({content:bundle.outputFiles[0].text});
  const cdp=await page.context().newCDPSession(page);await cdp.send('Performance.enable');
  const initial=await calculate(count,candles);
  const render=await page.evaluate(async({rows,outputs})=>{
   const a=window.adapter=PSPChart.createPineChart(document.querySelector('#chart'));a.setCandles(rows);
   const start=performance.now();window.layers=outputs.map((p,i)=>a.add(String(i),p));const syncMs=performance.now()-start;
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
   return {count:a.layerCount(),syncMs,paintOpportunityMs:performance.now()-start};
  },{rows:candles,outputs:initial.output});assert.equal(render.count,count);
  const changed=candles.map((c,i)=>i===candles.length-1?{...c,close:c.close+.2}:c);
  const refresh=await calculate(count,changed);
  const rerender=await page.evaluate(async({rows,outputs})=>{
   const a=window.adapter,start=performance.now();a.updateCandle(rows.at(-1));
   const next=outputs.map((p,i)=>a.add(String(i),p));window.layers.forEach(l=>a.remove(l));window.layers=next;
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return {count:a.layerCount(),ms:performance.now()-start};
  },{rows:changed,outputs:refresh.output});assert.equal(rerender.count,count);
  const metrics=Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(m=>[m.name,m.value]));
  const cleanup=await page.evaluate(()=>{const start=performance.now();window.layers.forEach(l=>window.adapter.remove(l));const remaining=window.adapter.layerCount();window.adapter.dispose();return {remaining,ms:performance.now()-start,canvases:document.querySelectorAll('#chart canvas').length,tables:document.querySelectorAll('[data-pine-table]').length};});
  assert.equal(cleanup.remaining,0);assert.equal(cleanup.canvases,0);assert.equal(cleanup.tables,0);assert.deepEqual(errors,[]);
  const compact=({output,...rest})=>rest;
  console.log('PINE_PERFORMANCE '+JSON.stringify({count,initial:compact(initial),refresh:compact(refresh),render,rerender,browserTaskSeconds:metrics.TaskDuration??null,browserHeapBytes:metrics.JSHeapUsedSize??null,requests,cleanup}));
  await page.close();
 }
}finally{await browser.close();}
