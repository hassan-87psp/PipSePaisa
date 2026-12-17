// Candle-close countdown on the real price scale. Page and fixture clocks are moved to chosen market moments.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {ORIGIN,openWorkspace} from './workspace-evidence-fixture.mjs';
const {chromium}=await import(process.env.FIXTURE_PLAYWRIGHT||'playwright'),backend=process.env.BACKEND_ROOT||'backend-candidate',out=path.resolve(process.env.EVIDENCE_DIR||'evidence');
const {renderWorkspace}=await import(pathToFileURL(path.resolve(backend,'api/private-chart.mjs')));await mkdir(out,{recursive:true});
const native=await chromium.launch({headless:true,...(process.env.FIXTURE_CHROMIUM?{executablePath:process.env.FIXTURE_CHROMIUM}:{})});
const realNow=Date.now.bind(Date);let shift=0;Date.now=()=>realNow()+shift;const at=t=>{shift=Date.parse(t)-realNow();};
const browser={newContext:async o=>{const c=await native.newContext(o);await c.addInitScript(shift=>{const Real=Date;window.fixtureShift=shift;window.Date=class extends Real{constructor(...a){if(a.length)super(...a);else super(Real.now()+window.fixtureShift);}static now(){return Real.now()+window.fixtureShift;}};},shift);return c;}};
const old={chartView:{timezone:'UTC',up:'#0b8f7a',down:'#e03340',grid:false,verticalGrid:false,countdown:false,margin:11},workspaceAutosave:false,favoriteIntervals:['1','15','240']};
const seconds=t=>{const m=/^(?:(\d+)d )?(?:(\d+):)?(\d+):(\d+)$/.exec(t);assert.ok(m,'countdown text '+t);return (Number(m[1])||0)*86400+(Number(m[2])||0)*3600+Number(m[3])*60+Number(m[4]);};
let opened=0;const open=async(time,options={})=>{at(time);opened=shift;const w=await openWorkspace(browser,{frontendRoot:'.',renderWorkspace,viewport:{width:1280,height:800},theme:'dark',...options,htmlPatch:h=>h.replace('const countdownAxisViews=[','window.fixtureCountdown=countdownAxisView;const countdownAxisViews=[')});await w.ready(1);await w.stream(1);return w;};
const read=w=>w.body(1).evaluate(()=>{const v=window.fixtureCountdown;return {text:v.text(),shown:v.visible(),y:v.coordinate(),color:v.backColor()};});
const until=async(w,test,label)=>{let v;for(let i=0;i<80;i++){v=await read(w);if(test(v))return v;await w.page.waitForTimeout(100);}assert.fail(label+' '+JSON.stringify(v));};
const move=async(w,t)=>{at(t);await w.body(1).evaluate((_,s)=>{window.fixtureShift=s;},shift);};
try{
 // An existing workspace that had it switched off: switched on once, everything else kept.
 let w=await open('2026-12-16T09:07:20Z',{prefs:old});let v=await until(w,v=>v.shown&&v.text,'countdown is visible');
 assert.deepEqual(await w.body(1).evaluate(()=>{const o=window.fixtureNative.options();return [document.getElementById('countdown-visible').checked,o.grid.vertLines.visible,o.grid.horzLines.visible,document.getElementById('scale-margin')?.value??'11'];}),[true,false,false,'11']);
 assert.ok(['#0b8f7a','#e03340'].includes(v.color),'uses the candle colour '+v.color);
 const price=await w.body(1).evaluate(()=>{const r=window.fixtureChart.displayedRows().at(-1);return window.fixtureChart.project({time:r.time,price:r.close}).y;});assert.ok(v.y-price>=14&&v.y-price<=22,'directly under the price label');
 // Ticks every second without further requests.
 let seen=-1;while(seen!==w.stats.history){seen=w.stats.history;await w.page.waitForTimeout(1500);}const before={...w.stats},values=[];for(let i=0;i<36;i++){const t=(await read(w)).text;if(t!==values.at(-1))values.push(t);await w.page.waitForTimeout(100);}
 assert.ok(values.length>=4,'updates each second '+values);for(let i=1;i<values.length;i++)assert.equal(seconds(values[i-1])-seconds(values[i]),1,'no skipped second '+values);assert.equal(w.stats.history,before.history,'no extra history requests');
 await w.page.screenshot({path:path.join(out,'countdown.png')});
 // Every offered timeframe.
 const every={1:60,2:120,3:180,5:300,10:600,15:900,20:1200,30:1800,45:2700,60:3600,120:7200,180:10800,240:14400,360:21600,480:28800,720:43200,D:86400},all=await w.body(1).evaluate(()=>[...document.getElementById('resolution').options].map(o=>o.value));assert.equal(all.length,19);
 for(const r of all){await w.body(1).evaluate((_,r)=>{const s=document.getElementById('resolution');s.value=r;s.dispatchEvent(new Event('change'));},r);await w.pane(1).locator('#displayed-timeframe[data-displayed-resolution="'+r+'"]').waitFor({state:'attached'});
  const ok=()=>{const now=Date.now()/1000;return every[r]?every[r]-now%every[r]:(r==='W'?Date.UTC(2026,11,21):Date.UTC(2027,0,1))/1000-now;};await until(w,v=>v.shown&&v.text&&Math.abs(seconds(v.text)-ok())<=1.6,'timeframe '+r);}
 // New candle, background tab and market close.
 await w.body(1).evaluate(()=>{const s=document.getElementById('resolution');s.value='5';s.dispatchEvent(new Event('change'));});await w.pane(1).locator('#displayed-timeframe[data-displayed-resolution="5"]').waitFor({state:'attached'});
 await move(w,'2026-12-16T09:24:57.5Z');await until(w,v=>/^00:0[0-2]$/.test(v.text),'runs down');await until(w,v=>/^04:5\d$|^05:00$/.test(v.text),'restarts with the new candle');
 await move(w,'2026-12-16T09:43:10Z');await w.body(1).evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await until(w,v=>/^01:4\d$/.test(v.text),'correct at once after returning to the tab');
 await move(w,'2026-12-16T22:15:00Z');await until(w,v=>v.text==='Closed','daily pause');
 // Switched off by the owner: stays off after a reload.
 await w.pane(1).locator('#settings-open').click();await w.pane(1).locator('[data-chart-settings-tab="scales"]').click();await w.pane(1).locator('#countdown-visible').uncheck();await w.pane(1).locator('#apply-chart-settings').click();await until(w,v=>!v.text,'can be hidden');
 await w.page.waitForFunction(()=>{const p=JSON.parse(localStorage.getItem('psp-private-chart-preferences-v1:owner'));return p.countdownShown&&p.chartView.countdown===false;});shift=opened;await w.page.reload();await w.ready(1);assert.equal(await w.body(1).evaluate(()=>document.getElementById('countdown-visible').checked),false);assert.equal(await w.page.evaluate(()=>JSON.parse(localStorage.getItem('psp-private-chart-preferences-v1:owner')).chartView.up),'#0b8f7a');
 assert.deepEqual(w.errors,[]);await w.context.close();
 // New workspace, Friday close inside an H4 candle.
 w=await open('2026-12-18T21:00:05Z',{prefs:{theme:undefined}});await w.body(1).evaluate(()=>{const s=document.getElementById('resolution');s.value='240';s.dispatchEvent(new Event('change'));});await until(w,v=>/^57:5\d$/.test(v.text),'Friday close');assert.deepEqual(w.errors,[]);await w.context.close();
 console.log('PASS candle countdown: default on, 19 timeframes, reset, recovery, market pause, Friday close and setting');
}finally{await native.close();}
