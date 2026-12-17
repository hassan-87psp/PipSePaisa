// Reproducible before/after performance and cleanup measurement on identical controlled data.
// Headless software rendering: compare states with each other, not with a physical display.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {fixtureTick,openWorkspace} from './workspace-evidence-fixture.mjs';
// This test switches between provider symbols; the released chart offers Gold only.
process.env.PSP_CHART_SYMBOLS='*';
const {chromium}=await import(process.env.FIXTURE_PLAYWRIGHT||'playwright');
const browser=await chromium.launch({headless:true,args:['--js-flags=--expose-gc','--enable-precise-memory-info'],...(process.env.FIXTURE_CHROMIUM?{executablePath:process.env.FIXTURE_CHROMIUM}:{})});
const report={};
for(const [state,frontendRoot,backend] of [['baseline',process.env.BASELINE_FRONTEND_ROOT||'baseline-frontend',process.env.BASELINE_BACKEND_ROOT||'baseline-backend'],['candidate','.',process.env.BACKEND_ROOT||'backend-candidate']]){
 const {renderWorkspace}=await import(pathToFileURL(path.resolve(backend,backend===(process.env.BASELINE_BACKEND_ROOT||'baseline-backend')?'api/private-chart.js':'api/private-chart.mjs')));const began=performance.now();
 const x=await openWorkspace(browser,{frontendRoot,renderWorkspace,viewport:{width:1440,height:900}});await x.ready(1);const readyMs=performance.now()-began,f=x.pane(1),body=x.body(1);
 const large=await body.evaluate(async()=>{const c=window.fixtureChart,start=Date.UTC(2019,0,2),w=3600000,rows=Array.from({length:47045},(_,i)=>{const p=2500+Math.sin(i/90)*300+Math.sin(i/7)*6;return {openTime:start+i*w,closeTime:start+i*w+w-1,open:p,high:p+4,low:p-4,close:p+1.5};});const next=()=>new Promise(r=>requestAnimationFrame(r)),t=performance.now();c.setCandles(rows);c.latest();await next();await next();const loadMs=performance.now()-t;
  const scale=window.fixtureNative.timeScale(),n=rows.length,times=[];let last=performance.now();for(let i=0;i<180;i++){const span=150+Math.abs(90-i)*12;scale.setVisibleLogicalRange({from:n-span-i*40,to:n-i*40});await next();const now=performance.now();times.push(now-last);last=now;}times.sort((a,b)=>a-b);return {candles:n,loadMs,panZoomMedianMs:times[90],panZoomP95Ms:times[170],fps:1000/(times.reduce((a,b)=>a+b)/times.length)};});
 await f.locator('button[data-resolution="5"]').click();await f.locator('#displayed-timeframe[data-displayed-resolution="5"]').waitFor();
 const heap=()=>body.evaluate(()=>{window.gc?.();window.gc?.();return performance.memory.usedJSHeapSize/1048576;});const heapBefore=await heap(),switching=[];
 for(let i=0;i<30;i++){const r=['1','15','60','5','240'][i%5],t=performance.now();await f.locator('button[data-resolution="'+r+'"]').click();await f.locator('#displayed-timeframe[data-displayed-resolution="'+r+'"]').waitFor();await f.locator('#history-status[data-state="available"]').waitFor({state:'attached'});switching.push(performance.now()-t);}
 for(let i=0;i<8;i++){const s=['EURUSD','BTCUSD','XAUUSD'][i%3];await f.locator('#symbol-open').click();await f.locator('#instrument-search').fill(s);await f.locator('#symbol-results [data-symbol="'+s+'"]').click();await f.locator('#displayed-timeframe[data-symbol="'+s+'"]').waitFor();}
 await x.page.waitForTimeout(500);const heapAfter=await heap(),hubs=await body.evaluate(()=>window.fixtureHubs.filter(h=>h.running).length);
 const dialogs=[];for(const id of ['#settings-open','#indicators-open','#interval-open'])for(let i=0;i<3;i++){dialogs.push(await body.evaluate((_,id)=>new Promise(r=>{const t=performance.now();document.querySelector(id).click();requestAnimationFrame(()=>requestAnimationFrame(()=>{const v=performance.now()-t;document.querySelector('dialog[open]')?.close();r(v);}));}),id));}
 const active=await f.locator('#displayed-timeframe').getAttribute('data-symbol');
 const stream=await body.evaluate((_,t)=>new Promise(resolve=>{const before=window.fixtureChart.renderMetrics(),end=performance.now()+4000;let sent=0;const id=setInterval(()=>{sent++;for(const hub of window.fixtureHubs)hub.emit('ReceiveTick',{...t,bid:t.bid*(1+(sent%9)*1e-5),ask:t.ask*(1+(sent%9)*1e-5),timestamp:new Date().toISOString()});if(performance.now()>end){clearInterval(id);setTimeout(()=>{const m=window.fixtureChart.renderMetrics(),work=m.workMs.slice().sort((a,b)=>a-b);resolve({sent,incremental:m.incremental-before.incremental,fullRedraws:m.full-before.full,medianFrameWorkMs:work[work.length>>1]});},200);}},20);}),fixtureTick(active));
 const median=a=>a.slice().sort((p,q)=>p-q)[a.length>>1],round=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,typeof v==='number'?+v.toFixed(2):v]));
 report[state]={readyMs:Math.round(readyMs),large:round(large),timeframeSwitchMedianMs:Math.round(median(switching)),heapMb:{before:+heapBefore.toFixed(1),after38Switches:+heapAfter.toFixed(1)},activeStreams:hubs,dialogOpenMedianMs:+median(dialogs).toFixed(1),stream:round(stream),errors:x.errors.length};
 if(state==='candidate'){assert.equal(hubs,1,'superseded streams must be closed');assert.equal(stream.fullRedraws,0,'ticks must not redraw the full series');assert.ok(heapAfter-heapBefore<40,'heap growth '+(heapAfter-heapBefore));assert.deepEqual(x.errors,[]);}
 if(state==='candidate'){await x.page.locator('#workspace-grid').selectOption('4');for(const i of [2,3,4])await x.ready(i);const per=[];for(const i of [1,2,3,4]){await x.stream(i);per.push(await x.body(i).evaluate(()=>window.fixtureHubs.filter(h=>h.running).length));}await x.page.waitForTimeout(500);report.fourPanes={streamsPerPane:per,fps:+(await x.page.evaluate(()=>new Promise(r=>{let n=0;const t=performance.now();(function go(){n++;performance.now()-t<2000?requestAnimationFrame(go):r(n/2);})();}))).toFixed(1)};await x.page.locator('#workspace-grid').selectOption('1');await x.page.waitForTimeout(300);assert.equal(await x.page.locator('#private-chart-host iframe').count(),1);assert.deepEqual(per,[1,0,0,0],'four charts share the connection of the first one');}
 await x.context.close();
}
await browser.close();console.log('PERFORMANCE_COMPARISON',JSON.stringify(report));
