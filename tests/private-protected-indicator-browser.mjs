// A shared indicator in the real shell and chart: drawings arrive, the script never reaches the browser.
import assert from 'node:assert/strict';import {mkdir} from 'node:fs/promises';import path from 'node:path';import {pathToFileURL} from 'node:url';
import {openWorkspace,fixtureBars,ORIGIN} from './workspace-evidence-fixture.mjs';
const {chromium}=await import(process.env.FIXTURE_PLAYWRIGHT||'playwright'),root=process.env.BACKEND_ROOT||'backend-candidate',load=f=>import(pathToFileURL(path.resolve(root,f))),out=path.resolve(process.env.EVIDENCE_DIR||'evidence');await mkdir(out,{recursive:true});
const {renderWorkspace}=await load('api/private-chart.mjs'),{createPineRuntime}=await load('lib/pine-runtime.mjs'),{createProtectedIndicators}=await load('lib/protected-indicators.mjs'),{createProtectedCandles}=await load('lib/protected-candles.mjs'),access=(await load('lib/private-chart-access.cjs')).default;
const ID='11111111-1111-4111-8111-111111111111',SOURCE=`//@version=6
indicator("Shared Edge", overlay=true, max_boxes_count=30)
// confidentialComment
secretLength = input.int(5, "Length", minval=2, maxval=50, group="Main")
secretAverage = ta.sma(close, secretLength)
plot(secretAverage, "Average", color=color.orange)
plot(secretAverage * 2, "secretScore", display=display.none)
if ta.crossover(close, secretAverage)
    box.new(bar_index - 1, high, bar_index + 2, low, text="Zone")
if barstate.islast
    log.info("secretReason")
var table t = table.new(position.bottom_left, 1, 1)
table.cell(t, 0, 0, "Len " + str.tostring(secretLength), text_color=color.white)`,PRIVATE=['secretLength','secretAverage','secretScore','secretReason','confidentialComment'];
const runtime=createPineRuntime(),web=async url=>{const u=new URL(url),interval=u.searchParams.get('interval'),bars=u.searchParams.has('to')?[]:fixtureBars('XAUUSD',interval,Number(u.searchParams.get('limit')));return {ok:true,status:200,json:async()=>({symbol:'XAUUSD',interval,bars})};};
let allowed=true,delay=0,runs=[],bodies=[];
const service=createProtectedIndicators({list:async()=>allowed?[{id:ID,title:'Shared Edge'}]:[],source:async({revision})=>allowed?{id:ID,title:'Shared Edge',revision:1,source:revision===1?null:SOURCE}:null,runtime,candles:createProtectedCandles({fetcher:web}),freshMs:0,perMinute:1000,startsPerMinute:1000}),handler=access.createHandler({authorize:async()=>true,protectedIndicators:service,workspace:()=>''});
const api=async(m,req)=>{if(m.mode!=='protected-indicator')return null;runs.push(m.query);if(delay)await new Promise(r=>setTimeout(r,delay));const reply={},res={setHeader(){},status(c){reply.status=c;return res;},json(b){reply.json=b;res.writableEnded=true;return res;},once(){},removeListener(){}};await handler({method:'POST',headers:{origin:ORIGIN,authorization:req.headers().authorization.replace('owner',Buffer.from('{"sub":"owner"}').toString('base64url'))},body:m,once(){},removeListener(){}},res);bodies.push(JSON.stringify(reply.json));return reply;};
const browser=await chromium.launch({headless:true,...(process.env.FIXTURE_CHROMIUM?{executablePath:process.env.FIXTURE_CHROMIUM}:{})});
try{
 const prepare=html=>html.replace('<head>','<head><script nonce="'+/nonce="([^"]+)"/.exec(html)[1]+'">window.sentToWorkers=[];{const W=window.Worker;window.Worker=class extends W{postMessage(m,...a){try{window.sentToWorkers.push(JSON.stringify(m)?.slice(0,20000));}catch{}return super.postMessage(m,...a);}};}</script>');
 const w=await openWorkspace(browser,{frontendRoot:'.',renderWorkspace,viewport:{width:1440,height:900},theme:'dark',api,workspaceExtra:{protectedIndicators:true},htmlPatch:prepare});await w.ready(1);await w.hourly(1);
 const f=w.pane(1),page=w.page,body=w.body(1),item=()=>body.evaluate(()=>{const i=window.fixtureChart.pine.items().find(x=>x.draft.protected);return i&&{ready:i.ready,n:i.n,error:i.error,values:i.plots[0]?.values.slice(-40),plots:i.plots.length,boxes:i.boxes.map(b=>[b.left,b.right,b.top]),table:i.tables[0]?.cells[0].text,rows:window.fixtureChart.displayedRows().length};}),until=async(check,label)=>{for(let i=0;i<160;i++){const v=await item();if(check(v))return v;await page.waitForTimeout(75);}assert.fail(label+' '+JSON.stringify(await item()).slice(0,500));};
 await f.locator('#indicators-open').click();await f.locator('#indicator-search').fill('shared');await f.locator('#indicator-kind').selectOption('protected:'+ID);await f.locator('#indicator-add').click();await f.locator('#indicator-dialog .dialog-close').click();
 const drawn=await until(v=>v?.ready,'the shared indicator is drawn');assert.equal(drawn.plots,1);assert.equal(drawn.table,'Len 5');assert.ok(drawn.boxes.length>5);
 // Same numbers on the same candles as the engine itself.
 const expected=async(length,resolution)=>{const rows=await body.evaluate(()=>window.fixtureChart.displayedRows().map(r=>({time:r.time??r.openTime/1000,open:r.open,high:r.high,low:r.low,close:r.close})));const r=runtime.run(runtime.compile(SOURCE),rows,{Length:length},{symbol:{ticker:'XAUUSD',mintick:.01,type:'commodity'},timeframe:resolution});return {values:r.plots[0].points.slice(-40).map(p=>p.value),boxes:r.boxes.map(b=>[b.left,b.right,b.top])};};
 const agree=async(length,resolution)=>{const a=await item(),e=await expected(length,resolution);assert.equal(a.n,a.rows);a.values.slice(0,-1).forEach((v,i)=>assert.ok(Math.abs(v-e.values[i])<.011,'value '+i+': '+v+' '+e.values[i]));const last=e.boxes.slice(-8,-1).map(String);assert.ok(last.every(b=>a.boxes.map(String).includes(b)),'zones sit on the same candles');};await agree(5,'60');
 await page.screenshot({path:path.join(out,'protected-indicator.png')});
 // Legend: settings without any way to the source.
 const line=f.locator('.indicator-line[data-indicator-id="protected:'+ID+'"]');await line.hover();await line.locator('[data-indicator-control="more"]').click();assert.deepEqual(await f.locator('.indicator-menu button').allInnerTexts(),['Settings…','Hide','Remove']);await f.locator('.indicator-menu [data-indicator-control="settings"]').click();
 const dialog=page.locator('.protected-settings');await dialog.waitFor();assert.ok(!/source|pine/i.test(await dialog.innerText()));await dialog.getByLabel('Length',{exact:true}).fill('9');await dialog.getByLabel('Length',{exact:true}).press('Tab');await dialog.getByRole('button',{name:'Apply',exact:true}).click();await until(v=>v?.table==='Len 9'&&v.ready,'changed settings are calculated');await agree(9,'60');
 // Switching quickly: abandoned timeframes are not drawn and the last one is.
 const change=r=>body.evaluate((_,r)=>{const s=document.getElementById('resolution');s.value=r;s.dispatchEvent(new Event('change'));},r),shown=r=>f.locator('#displayed-timeframe[data-displayed-resolution="'+r+'"]').waitFor({state:'attached'});delay=700;await change('15');await shown('15');assert.equal((await item()).ready,false,'zones of the old timeframe are removed at once');await change('240');await shown('240');delay=0;const last=await until(v=>v?.ready,'the last timeframe is drawn');assert.equal(runs.at(-1).resolution,'240');await page.waitForTimeout(900);assert.equal((await item()).n,(await item()).rows);await agree(9,'240');assert.ok(last);
 // Restored after a reload with the saved settings.
 await page.reload();await w.ready(1);await until(v=>v?.ready&&v.table==='Len 9','the choice is restored');
 // Nothing the browser can reach holds the script.
 const places={answers:bodies.join('\n'),requests:JSON.stringify(runs),shell:await page.content(),storage:await page.evaluate(()=>JSON.stringify([{...localStorage},{...sessionStorage}])),databases:await page.evaluate(async()=>JSON.stringify(await indexedDB.databases())),chart:await body.evaluate(()=>document.documentElement.outerHTML),workers:await body.evaluate(()=>window.sentToWorkers.join('\n')),item:await body.evaluate(()=>{const i=window.fixtureChart.pine.items().find(x=>x.draft.protected);return JSON.stringify({draft:i.draft,raw:i.raw,warnings:i.warnings,logs:i.logs,alerts:i.alerts});})};
 assert.ok(places.workers.length>50,'worker messages were observed');for(const [name,text] of Object.entries(places))for(const p of PRIVATE)assert.ok(!text.includes(p),name+' holds '+p);assert.equal(places.item.includes('"source"'),false);
 // Access that ends removes the indicator at the next request.
 allowed=false;await change('60');for(let i=0;i<100&&await item();i++)await page.waitForTimeout(75);assert.equal(await item(),undefined,'the indicator is gone');assert.match(await f.locator('#error').textContent(),/Access to this indicator has ended/);assert.equal(await page.evaluate(()=>localStorage.getItem('psp-protected-indicators-v1:owner')),'[]');
 assert.deepEqual(w.errors,[]);await w.context.close();
 // A server without the feature: no extra request, no change.
 runs=[];const plain=await openWorkspace(browser,{frontendRoot:'.',renderWorkspace,viewport:{width:1000,height:700},api});await plain.ready(1);assert.equal(runs.length,0);assert.deepEqual(plain.errors,[]);await plain.context.close();
 console.log('PASS shared indicator: drawings, settings, timeframe switching, restore, revocation, and no script in any browser-reachable place');
}finally{await browser.close();}
