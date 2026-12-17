// End-to-end Pine workflow in the real shell, real protected renderer and real sandbox worker.
// Authentication, storage, quotes and candles are controlled fixtures; nothing here is genuine market data.
import assert from 'node:assert/strict';import path from 'node:path';import {mkdir} from 'node:fs/promises';import {pathToFileURL} from 'node:url';
import {openWorkspace} from './workspace-evidence-fixture.mjs';
const {chromium}=await import(process.env.FIXTURE_PLAYWRIGHT||'playwright');const backend=process.env.BACKEND_ROOT||'backend-candidate',out=process.env.EVIDENCE_DIR||'premium-editor-evidence';
const {renderWorkspace}=await import(pathToFileURL(path.resolve(backend,'api/private-chart.mjs')));await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.FIXTURE_CHROMIUM?{executablePath:process.env.FIXTURE_CHROMIUM}:{})});
// Independent demonstration script: user types, loops, MTF requests, drawings, a table, inputs and alerts.
const DEMO=`// Public fixture licence header
//@version=6
indicator("Structure Demo", "Structure", overlay=true, max_boxes_count=100, max_labels_count=100)
len = input.int(5, "Pivot length", minval=2, maxval=20, group="Structure", tooltip="Bars on each side")
showTable = input.bool(true, "Show panel", group="Panel")
place = input.string("Top Right", "Panel position", options=["Top Right", "Bottom Left"], group="Panel")
tint = input.color(color.new(color.blue, 75), "Zone color", group="Structure")
type Zone
    float top
    float bottom
    int left
    box view
var zones = array.new<Zone>()
method extend(Zone z, int right) =>
    if na(z.view)
        z.view := box.new(z.left, z.top, right, z.bottom, bgcolor=tint, border_color=color.blue, text="ZONE", text_color=color.white, text_size=size.small)
    else
        box.set_right(z.view, right)
top = ta.pivothigh(high, len, len)
if not na(top)
    zones.push(Zone.new(top, top - ta.atr(14), bar_index - len))
    if zones.size() > 12
        old = zones.shift()
        box.delete(old.view)
trend() => ta.ema(close, 20) > ta.ema(close, 50) ? 1 : -1
t5 = request.security(syminfo.tickerid, "5", trend(), lookahead=barmerge.lookahead_off)
t60 = request.security(syminfo.tickerid, "60", trend(), lookahead=barmerge.lookahead_off)
td = request.security(syminfo.tickerid, "D", trend(), lookahead=barmerge.lookahead_off)
if barstate.islast
    for z in zones
        z.extend(bar_index + 3)
    label.new(bar_index + 2, close, str.tostring(close, format.mintick), style=label.style_label_left, color=color.orange, textcolor=color.black, size=size.small)
var panel = table.new(position.top_right, 2, 4, bgcolor=#0b1220, border_color=#26324a, border_width=1)
word(int t) => t == 1 ? "BULL" : t == -1 ? "BEAR" : "N/A"
if barstate.islast and showTable
    table.set_position(panel, place == "Top Right" ? position.top_right : position.bottom_left)
    for [i, row] in array.from("5m " + word(t5), "1h " + word(t60), "1D " + word(td))
        panel.cell(0, i, syminfo.ticker, text_color=color.silver, text_size=size.small)
        panel.cell(1, i, row, text_color=str.contains(row, "BULL") ? color.lime : color.red, text_size=size.small)
plot(ta.ema(close, 20), "Fast", color.orange)
plotshape(ta.crossover(close, ta.ema(close, 50)), "Cross", shape.triangleup, location.belowbar, color.lime)
barcolor(close > open ? color.teal : color.red)
alertcondition(close > 0, "Price update", "{{ticker}} {{interval}} {{close}}")`;
const storeScript=`(()=>{const base=window.supabase.createClient;window.supabase.createClient=()=>{const client=base(),from=client.from.bind(client);client.from=table=>{if(table!=='psp_private_pine_scripts')return from(table);const load=()=>JSON.parse(sessionStorage.getItem('fixture-pine')||'[]'),keep=v=>sessionStorage.setItem('fixture-pine',JSON.stringify(v));let filters={},kind='list',values;const hit=r=>Object.entries(filters).every(([k,v])=>r[k]===v),run=()=>{const rows=load();if(kind==='insert'){const row={...values,id:crypto.randomUUID()};keep([row,...rows]);return {data:row};}const i=rows.findIndex(hit);if(i<0)return {data:null};if(kind==='delete'){const [row]=rows.splice(i,1);keep(rows);return {data:row};}rows[i]={...rows[i],...values};keep(rows);return {data:rows[i]};};const q={select:()=>q,order:()=>q,eq:(k,v)=>(filters[k]=v,q),limit:async()=>({data:load().filter(hit)}),insert:v=>(kind='insert',values=v,q),update:v=>(kind='update',values=v,q),delete:()=>(kind='delete',q),single:async()=>run(),maybeSingle:async()=>run()};return q;};return client;};})();`;
async function session(options){const w=await openWorkspace(browser,{frontendRoot:'.',renderWorkspace,authExtra:storeScript,...options,prefs:{...options.prefs}});return w;}
async function openEditor(w){await w.page.locator('#pine-toggle').click();const source=w.page.getByLabel('Pine Script source');await source.waitFor({timeout:30000});return source;}
const data=w=>w.body(1).evaluate(()=>{const d=document.getElementById('chart').dataset;return {count:d.pineCount,engine:d.pineEngine,error:d.pineError??null,draw:d.pineDrawError??null,metrics:JSON.parse(d.pineMetrics||'{}'),items:window.fixtureChart.pine.items().map(i=>({title:i.title,n:i.n,boxes:i.boxes.length,labels:i.labels.length,tables:i.tables.map(t=>[t.position,t.cells.map(c=>c.text)]),plots:i.plots.map(p=>p.values.at(-1)),trades:i.trades.length}))};});
try{
 const w=await session({viewport:{width:1600,height:1000},theme:'dark'});const {page}=w;await w.ready(1);
 // Verify genuine-field volume transport and persistent instance identity with the actual protected chart/worker.
 await w.body(1).evaluate(async()=>{const c=window.fixtureChart;await c.pine.apply({id:'tf-volume-fixture',source:'//@version=6\nindicator("Timeframe volume",overlay=true)\nplot(volume)',input_overrides:{},display_settings:{}});});
 await w.pane(1).locator('#indicators-open').click();await w.pane(1).locator('#indicator-kind').selectOption('Volume');await w.pane(1).locator('#indicator-length').fill('3');await w.pane(1).locator('#indicator-add').click();await w.pane(1).locator('.indicator-row[data-kind="Volume"]').waitFor();
 const row=w.pane(1).locator('.indicator-row[data-kind="Volume"]');
 await row.locator('summary').click();
 for(const [label,value] of [['Up bar color','#112233'],['Down bar color','#445566'],['Volume opacity','0.5'],['Indicator pane size','0.45']])await row.getByLabel(label,{exact:true}).evaluate((el,value)=>{el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}));},value);
 await row.getByLabel('Show volume moving average',{exact:true}).uncheck();
 await w.pane(1).locator('#indicator-dialog .dialog-close').click();
 const indicatorId=await w.body(1).evaluate(()=>window.fixtureChart.indicators().find(i=>i.kind==='Volume').id);
 for(const tf of ['5','60','D','1']){
  await w.pane(1).locator('[data-resolution="'+tf+'"]').first().click();await w.pane(1).locator('#displayed-timeframe[data-displayed-resolution="'+tf+'"]').waitFor({timeout:45000});
  const checked=await w.body(1).evaluate(async(_,args)=>{for(let n=0;n<200;n++){const c=window.fixtureChart,p=c.pine.items().find(i=>i.id==='tf-volume-fixture'),v=c.indicators().find(i=>i.id===args.id),rows=c.displayedRows();if(p?.ready&&p.n===rows.length&&v?.plots?.[0]?.length&&p.plots[0]?.values?.length){const point=v.plots[0].at(-1),rowIndex=rows.findIndex(r=>r.time===point.time);if(rowIndex>=0&&Number.isFinite(rows[rowIndex].tickVolume)&&p.plots[0].values[rowIndex]===point.value)return {id:v.id,value:point.value,source:rows[rowIndex].tickVolume,style:[v.paneSize,v.upColor,v.downColor,v.opacity,v.maVisible],color:point.color};}await new Promise(r=>setTimeout(r,50));}throw Error('Volume/Pine mismatch or indicator lost on '+args.tf);},{id:indicatorId,tf});
  assert.equal(checked.id,indicatorId);assert.equal(checked.value,checked.source);assert.ok(checked.value>0);assert.deepEqual(checked.style,[.45,'#112233','#445566',.5,false]);assert.ok(['rgba(17,34,51,0.5)','rgba(68,85,102,0.5)'].includes(checked.color));
 }
 await w.body(1).evaluate(async(_,id)=>{const c=window.fixtureChart;c.indicatorAction(id,'remove');await c.pine.remove('tf-volume-fixture');},indicatorId);
 console.log('PASS: optional tick volume histogram and custom Pine volume preserve identity and values on M5, H1, D1 and M1.');
 await w.pane(1).locator('#indicators-open').click();await w.pane(1).locator('#indicator-kind').selectOption('MACD');await w.pane(1).locator('#indicator-add').click();const macd=w.pane(1).locator('.indicator-row[data-kind="MACD"]');await macd.locator('summary').click();for(const [key,value] of [['fast','3'],['slow','6'],['signal','2']]){await macd.getByLabel('MACD '+key,{exact:true}).evaluate((el,value)=>{el.value=value;el.dispatchEvent(new Event('change',{bubbles:true}));},value);}await w.pane(1).locator('#indicator-dialog .dialog-close').click();const macdState=await w.body(1).evaluate(()=>{const c=window.fixtureChart,v=c.indicators().find(i=>i.kind==='MACD'),point=v.plots[0].at(-1);return {id:v.id,parameters:v.parameters,key:c.indicatorKey(v),value:c.indicatorValueAt(c.indicatorKey(v),point.time),defaultValue:c.indicatorValueAt('MACD:'+v.length,point.time),point:point.value};});assert.deepEqual(macdState.parameters,{fast:3,slow:6,signal:2});assert.ok(macdState.key.endsWith(':3,6,2'));assert.equal(macdState.value,macdState.point);assert.equal(macdState.defaultValue,null);await w.pane(1).locator('[data-resolution="5"]').first().click();await w.pane(1).locator('#displayed-timeframe[data-displayed-resolution="5"]').waitFor({timeout:45000});assert.deepEqual(await w.body(1).evaluate((_,id)=>window.fixtureChart.indicators().find(i=>i.id===id).parameters,macdState.id),macdState.parameters);await w.body(1).evaluate((_,id)=>window.fixtureChart.indicatorAction(id,'remove'),macdState.id);await w.pane(1).locator('[data-resolution="1"]').first().click();await w.pane(1).locator('#displayed-timeframe[data-displayed-resolution="1"]').waitFor({timeout:45000});console.log('PASS: MACD parameters and exact alert identity survive timeframe change.');


 const menu=async label=>{await page.getByLabel('More actions',{exact:true}).click();await page.getByRole('button',{name:label,exact:true}).click();};
 const source=await openEditor(w),status=page.locator('.psp-pine-editor [role=status]');
 await page.getByLabel('Indicator name').fill('Structure');await source.fill(DEMO);
 // One compact row: every primary action is visible on a single line and errors stay on screen.
 const bar=await page.locator('.pine-bar').evaluate(el=>({h:el.getBoundingClientRect().height,wrapped:el.scrollWidth>el.clientWidth+1}));assert.ok(bar.h<=40&&!bar.wrapped,JSON.stringify(bar));
 await page.getByRole('button',{name:'Add to Chart',exact:true}).click();await status.filter({hasText:'Indicator added to your chart.'}).waitFor({timeout:60000});
 let d=await data(w);assert.equal(d.engine,'worker');assert.equal(d.count,'1');assert.equal(d.draw,null);assert.ok(d.items[0].boxes>0&&d.items[0].boxes<=12);assert.equal(d.items[0].labels,1);assert.equal(d.items[0].tables[0][1].length,6);assert.ok(d.items[0].tables[0][1].filter(x=>/BULL|BEAR/.test(x)).length===3,JSON.stringify(d.items[0].tables));
 await page.screenshot({path:path.join(out,'pine-structure-demo.png')});
 // A candle refresh in the same frame must not restore the view that Latest just replaced.
 const view=await w.body(1).evaluate(async()=>{const c=window.fixtureChart,rows=c.displayedRows().map(r=>({openTime:r.time*1000,closeTime:r.time*1000+59999,open:r.open,high:r.high,low:r.low,close:r.close})),two=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));c.navigate(rows[50].openTime/1000,rows[50].openTime/1000,true);await two();c.latest();c.refreshCandles(rows);await two();return [c.visibleDates().to,rows.at(-1).openTime/1000];});assert.equal(view[0],view[1]);
 // Live updates recalculate only the open candle and keep drawings stable.
 await w.stream(1);await page.waitForTimeout(2500);const live=await data(w);assert.ok(live.metrics.calculations>d.metrics.calculations,'live ticks recalculate');assert.equal(live.items[0].boxes,d.items[0].boxes);assert.equal(live.items[0].labels,1,'redrawn objects never accumulate');assert.ok(live.metrics.lastMs<250,'incremental recalculation '+live.metrics.lastMs);
 // Typed settings: groups, options, range validation and per-instance persistence.
 await page.getByRole('button',{name:'Settings',exact:true}).last().click();const dialog=page.locator('.pine-settings-dialog');await dialog.getByLabel('Panel position',{exact:true}).waitFor();assert.deepEqual(await dialog.locator('.pine-input-group').allInnerTexts(),['Structure','Panel']);await dialog.getByLabel('Panel position',{exact:true}).selectOption({label:'Bottom Left'});await dialog.getByLabel('Pivot length',{exact:true}).fill('3');await dialog.getByLabel('Pivot length',{exact:true}).press('Tab');
 await dialog.getByRole('button',{name:'Alerts',exact:true}).click();await dialog.getByLabel('Alert Price update',{exact:true}).selectOption('bar');await status.filter({hasText:'Browser alert enabled: Price update.'}).waitFor({state:'attached'});await page.screenshot({path:path.join(out,'pine-alert-settings.png')});
 await dialog.getByRole('button',{name:'Apply',exact:true}).click();await status.filter({hasText:'Indicator settings applied.'}).waitFor({timeout:60000});d=await data(w);assert.equal(d.items[0].tables[0][0],'bottom_left');
 await page.waitForFunction(()=>Object.keys(localStorage).some(k=>k.startsWith('psp-pine-alerts:')&&JSON.parse(localStorage[k]).history.length),null,{timeout:130000}).catch(()=>{throw Error('browser alert was not delivered on a new candle');});
 const history=await page.evaluate(()=>{const k=Object.keys(localStorage).find(k=>k.startsWith('psp-pine-alerts:'));return JSON.parse(localStorage[k]).history;});assert.equal(history[0].title,'Price update');assert.match(history[0].message,/^XAUUSD \d+ \d+/);assert.equal(new Set(history.map(h=>h.time)).size,history.length,'one alert per candle');
 // Changing timeframe and symbol recalculates without stale visuals.
 const initialPine=await w.body(1).evaluate(()=>{const x=window.fixtureChart.pine.items()[0];return {id:x.id,hidden:x.hidden};});
 await w.pane(1).locator('#indicators-open').click();await w.pane(1).locator('#indicator-kind').selectOption('SMA');await w.pane(1).locator('#indicator-add').click();await w.pane(1).locator('#indicator-dialog .dialog-close').click();
 const smaId=await w.body(1).evaluate(()=>window.fixtureChart.indicators().find(i=>i.kind==='SMA').id);
 for(const tf of ['1','5','15','60','240','D','1']){await w.pane(1).locator('[data-resolution="'+tf+'"]').first().click();await w.pane(1).locator('#displayed-timeframe[data-displayed-resolution="'+tf+'"]').waitFor({timeout:45000});await w.body(1).evaluate(async(_,args)=>{for(let i=0;i<400;i++){const c=window.fixtureChart,x=c.pine.items().find(v=>v.id===args.id),s=c.indicators().find(v=>v.id===args.smaId);if(x?.ready&&x.n>0&&x.hidden===args.hidden&&x.tables[0]?.cells.length===6&&s?.warm&&s.plots[0].length)return;await new Promise(r=>setTimeout(r,50));}throw Error('indicator did not recalculate after '+args.tf);},{...initialPine,smaId,tf});}d=await data(w);assert.equal(d.error,null);assert.equal(d.items[0].tables[0][1].length,6);console.log('PRIVATE_PINE_AND_BUILTIN_TIMEFRAME_ACCEPTANCE',JSON.stringify(d.metrics));
 // Chart legend: every control works on the chart itself, for built-in and Pine indicators.
 const legend=w.pane(1).locator('#indicator-legend'),sma=()=>w.body(1).evaluate(()=>{const c=window.fixtureChart,x=c.indicators().find(i=>i.kind==='SMA');return x&&{length:x.length,color:x.color,width:x.width,visible:x.visible,intervals:x.intervals,points:x.plots[0].length,id:x.id};}),original=await sma(),pineLine=legend.locator('[data-source="pine"]').first(),pineName=(await pineLine.locator('.name').innerText()).trim();
 assert.equal(original.id,smaId,'the built-in indicator keeps its identity through seven timeframe changes');assert.match(await legend.locator('[data-source="study"] .values').innerText(),/\d/);
 assert.equal(await legend.locator('[data-source="study"] .tools button').count(),4);
 await legend.getByRole('button',{name:/^Hide SMA/}).click();assert.equal((await sma()).visible,false);await legend.getByRole('button',{name:/^Show SMA/}).click();assert.equal((await sma()).visible,true);
 const studyDialog=w.pane(1).locator('#study-dialog'),openStudy=async()=>{await legend.locator('[data-source="study"] [data-indicator-control="settings"]').first().click();await studyDialog.waitFor();};
 await openStudy();await studyDialog.getByLabel('Length',{exact:true}).fill('50');await studyDialog.getByLabel('Length',{exact:true}).press('Tab');assert.equal((await sma()).length,50);await studyDialog.getByRole('tab',{name:'Style'}).click();await studyDialog.getByLabel('Line width').selectOption('4');assert.equal((await sma()).width,4);await page.screenshot({path:path.join(out,'indicator-settings.png')});await studyDialog.getByRole('button',{name:'Cancel',exact:true}).click();assert.deepEqual(await sma(),original,'Cancel restores every setting');
 await openStudy();await studyDialog.getByLabel('Length',{exact:true}).fill('9999');await studyDialog.getByLabel('Length',{exact:true}).press('Tab');assert.equal((await sma()).length,original.length,'an invalid length is refused');assert.match(await studyDialog.getByRole('status').innerText(),/between 2 and 500/);
 await studyDialog.getByRole('tab',{name:'Visibility'}).click();await studyDialog.getByLabel('Show on 1m',{exact:true}).uncheck();await studyDialog.getByRole('button',{name:'OK',exact:true}).click();assert.equal(await legend.locator('[data-source="study"]').getAttribute('data-hidden'),'true','hidden on the excluded timeframe');
 const smaLine=()=>w.body(1).evaluate(()=>window.fixtureChart.indicatorSeriesVisible('SMA'));assert.equal(await smaLine(),false);await w.pane(1).locator('[data-resolution="5"]').first().click();await w.pane(1).locator('#displayed-timeframe[data-displayed-resolution="5"]').waitFor();await legend.locator('[data-source="study"][data-hidden="false"]').waitFor();assert.equal(await smaLine(),true);
 await legend.locator('[data-source="study"] [data-indicator-control="more"]').click();await w.pane(1).getByRole('menuitem',{name:'Duplicate'}).click();assert.equal(await legend.locator('[data-source="study"]').count(),2);await legend.locator('[data-source="study"] [data-indicator-control="remove"]').last().click();await legend.locator('[data-source="study"] [data-indicator-control="remove"]').first().click();assert.equal(await legend.locator('[data-source="study"]').count(),0);
 await w.pane(1).locator('[data-resolution="1"]').first().click();await w.pane(1).locator('#displayed-timeframe[data-displayed-resolution="1"]').waitFor();await legend.locator('[data-source="pine"][data-state="ready"]').waitFor();
 await pineLine.getByRole('button',{name:'Hide '+pineName}).click();assert.equal(await w.body(1).evaluate(()=>window.fixtureChart.pine.items()[0].hidden),true);await pineLine.getByRole('button',{name:'Show '+pineName}).click();
 // Pine settings open from the legend without opening the editor panel.
 await page.locator('#pine-toggle').click();await page.locator('#private-editor').waitFor({state:'hidden'});await pineLine.locator('[data-indicator-control="settings"]').click();const pineDialog=page.locator('.psp-pine-editor dialog[open]');await pineDialog.waitFor({timeout:20000});assert.ok((await pineDialog.boundingBox()).width>200);assert.equal((await page.locator('#private-editor').boundingBox()).height,0,'the editor panel stays closed');await page.screenshot({path:path.join(out,'pine-legend-settings.png')});await pineDialog.getByRole('button',{name:'Cancel',exact:true}).click();await page.locator('#private-editor').waitFor({state:'hidden'});
 await pineLine.locator('[data-indicator-control="more"]').click();await w.pane(1).getByRole('menuitem',{name:'Edit Pine source'}).click();await page.getByLabel('Pine Script source').waitFor({state:'visible'});
 // A second independent instance and a strategy with executions, report and trade markers.
 await menu('New');await page.getByLabel('Indicator name').fill('Cross strategy');await source.fill('//@version=6\nstrategy("Cross strategy", overlay=true, initial_capital=10000, commission_type=strategy.commission.percent, commission_value=0.01)\nf = ta.ema(close, 9)\ns = ta.ema(close, 21)\nif ta.crossover(f, s)\n    strategy.entry("Long", strategy.long)\nif ta.crossunder(f, s)\n    strategy.entry("Short", strategy.short)\nplot(f, "Fast", color.aqua)\nplot(s, "Slow", color.fuchsia)');
 await menu('Strategy Tester');await status.filter({hasText:/Backtest complete|Line \d|failed/}).waitFor({timeout:60000});const report=page.getByRole('region',{name:'Strategy results'});assert.match(await report.innerText(),/Profit factor/);assert.ok(await report.locator('tr[data-result]').count()>3);assert.equal(await report.locator('svg.pine-equity path').count(),1);assert.ok((await report.locator('svg.pine-equity').boundingBox()).width>300,'equity curve keeps its full width');await report.scrollIntoViewIfNeeded();await page.screenshot({path:path.join(out,'pine-strategy-report.png')});
 await menu('Compile');await status.filter({hasText:'Compilation passed.'}).waitFor({timeout:60000});await page.getByRole('button',{name:'Add to Chart',exact:true}).click();await status.filter({hasText:'Indicator added to your chart.'}).waitFor({timeout:60000});d=await data(w);assert.equal(d.count,'2');assert.ok(d.items.find(i=>i.title==='Cross strategy').trades>3);await page.locator('#pine-toggle').click();await page.waitForTimeout(500);await page.screenshot({path:path.join(out,'pine-two-instances.png')});
 // Editor operations: multi-line indent, comment toggle, completion, replace all, undo and redo.
 await page.locator('#pine-toggle').click();await source.fill('//@version=6\nindicator("E")\nif close > open');await source.press('End');await source.press('Control+End');await source.press('Enter');await source.pressSequentially('x = 1');assert.match(await source.inputValue(),/if close > open\n    x = 1$/);await source.press('Control+/');assert.match(await source.inputValue(),/\n    \/\/ x = 1$/);await source.press('Control+z');assert.match(await source.inputValue(),/\n    x = 1$/);await source.press('Control+y');assert.match(await source.inputValue(),/\/\/ x = 1$/);
 await source.press('Enter');await source.pressSequentially('y = ta.supert');await source.press('Control+Space');await page.getByLabel('Pine code suggestions').waitFor({state:'visible'});await page.getByLabel('Pine code suggestions').press('Enter');assert.match(await source.inputValue(),/y = ta\.supertrend$/);
 await source.fill('//@version=6\nindicator("E")\nwhile true\n    close\nplot(close)');await menu('Compile');await status.filter({hasText:/Execution (time )?limit/}).waitFor({timeout:60000});assert.match(await status.innerText(),/Line \d+/);assert.ok(await status.evaluate(el=>{const a=el.getBoundingClientRect(),h=document.getElementById('private-editor').getBoundingClientRect();return a.top>=h.top&&a.bottom<=h.bottom+1;}),'compiler error is visible without scrolling');d=await data(w);assert.equal(d.count,'2','a runaway script never affects running instances');
 assert.deepEqual(w.errors,[]);console.log('PASS: Pine workspace fixture — editor, worker engine, MTF panel, drawings, settings, alerts, timeframe change, strategy report and isolation',JSON.stringify(d.metrics));await w.context.close();
 for(const [name,viewport] of [['mobile',{width:390,height:844}],['tablet',{width:820,height:1180}]]){const m=await session({viewport,theme:'dark'});await m.ready(1);const r=await m.body(1).evaluate(async(_,source)=>{const q=await window.fixtureChart.pine.apply({id:'m',source,input_overrides:{},display_settings:{}});await new Promise(r=>setTimeout(r,500));return {outputs:q.outputs,error:document.getElementById('chart').dataset.pineDrawError??null};},DEMO);assert.equal(r.error,null);assert.equal(r.outputs.tables,1);await m.page.screenshot({path:path.join(out,'pine-structure-'+name+'.png')});await m.page.locator('#pine-toggle').click();const line=m.page.locator('.pine-bar');await line.waitFor();assert.ok(await line.evaluate(el=>el.getBoundingClientRect().height<=40&&el.scrollWidth<=el.clientWidth+1),name+' editor row fits');await m.page.getByLabel('More actions',{exact:true}).click();await m.page.waitForFunction(()=>{const r=document.querySelector('.pine-menu').getBoundingClientRect();return r.width>0&&r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight;},null,{timeout:3000}).catch(()=>{throw Error(name+' editor menu must fit');});await m.page.screenshot({path:path.join(out,'pine-editor-'+name+'.png')});assert.deepEqual(m.errors,[]);await m.context.close();}
}finally{await browser.close();}
