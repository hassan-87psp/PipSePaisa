// Placing, snapping, nudging and Fibonacci settings with the real pointer, keyboard and dialogs.
import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import * as t0 from './workspace-evidence-fixture.mjs';
const {openWorkspace}=t0;
const {chromium}=await import(process.env.FIXTURE_PLAYWRIGHT||'playwright'),backend=process.env.BACKEND_ROOT||'backend-candidate',shots=process.env.DRAWING_SHOTS||'';
const {renderWorkspace}=await import(pathToFileURL(path.resolve(backend,'api/private-chart.mjs')));
const browser=await chromium.launch({headless:true,...(process.env.FIXTURE_CHROMIUM?{executablePath:process.env.FIXTURE_CHROMIUM}:{})});
try{
 const w=await openWorkspace(browser,{frontendRoot:'.',renderWorkspace,viewport:{width:1280,height:800},theme:'dark'});await w.ready(1);await w.hourly(1);
 const f=w.pane(1),page=w.page,body=w.body(1);let box=await f.locator('#chart').boundingBox();const X=x=>box.x+x,Y=y=>box.y+y;
 const rows=()=>body.evaluate(()=>window.fixtureDraw.rows()),last=async()=>(await rows()).at(-1),px=()=>body.evaluate(()=>window.fixtureDraw.rows().at(-1).points.map(p=>window.fixtureChart.project(p))),choose=kind=>body.evaluate((_,k)=>document.querySelector('[data-drawing="'+k+'"]').click(),kind);
 const near=(a,b,t=1.6)=>assert.ok(Math.abs(a.x-b.x)<=t&&Math.abs(a.y-b.y)<=t,JSON.stringify(a)+' is not at '+JSON.stringify(b));
 const press=async(from,to,key)=>{await page.mouse.move(X(from.x),Y(from.y));await page.mouse.down();await page.mouse.move(X(to.x),Y(to.y),{steps:5});if(key)await page.keyboard.down(key);await page.mouse.up();if(key)await page.keyboard.up(key);};
 // Press, drag and release draws a complete two-point tool; a double click does not leave an empty one.
 for(const kind of ['trendline','rectangle','fibonacci','arrow','price-range']){await choose(kind);await press({x:300,y:420},{x:520,y:310});const p=await px();assert.equal((await last()).kind,kind);near(p[0],{x:300,y:420});near(p[1],{x:520,y:310});assert.equal(await body.evaluate(()=>window.fixtureDraw.selected()),null);}
 assert.equal((await rows()).length,5);await choose('trendline');await page.mouse.dblclick(X(700),Y(300));assert.equal((await rows()).length,5,'double click leaves the line open');await page.keyboard.press('Escape');
 // Three-point tool: drag for the first two, one click for the third.
 await choose('channel');await press({x:300,y:430},{x:500,y:330});await page.mouse.click(X(500),Y(420));assert.equal((await last()).kind,'channel');
 // Shift makes a rectangle square, while drawing and on a corner.
 await choose('rectangle');await press({x:300,y:420},{x:430,y:380},'Shift');let p=await px();assert.ok(Math.abs(Math.abs(p[1].x-p[0].x)-Math.abs(p[1].y-p[0].y))<1.5,'square '+JSON.stringify(p));
 await page.mouse.move(X(p[1].x),Y(p[1].y));await page.mouse.down();await page.mouse.move(X(p[1].x+60),Y(p[1].y-5),{steps:3});await page.keyboard.down('Shift');await page.mouse.up();await page.keyboard.up('Shift');p=await px();assert.ok(Math.abs(Math.abs(p[1].x-p[0].x)-Math.abs(p[1].y-p[0].y))<1.5,'still square');
 // Magnet: weak only close to a candle price, strong always, Ctrl reverses it.
 const candle=await body.evaluate(()=>{const all=window.fixtureChart.displayedRows(),r=all.at(-60),at=v=>window.fixtureChart.project({time:r.time,price:v});return {time:r.time,high:r.high,low:r.low,open:r.open,close:r.close,top:at(r.high),bottom:at(r.low)};}),magnet=f.locator('#draw-magnet'),one=async(x,y,key)=>{await choose('horizontal-ray');if(key)await page.keyboard.down(key);await page.mouse.move(X(x),Y(y));await page.mouse.click(X(x),Y(y));if(key)await page.keyboard.up(key);return (await last()).points[0];};
 let at=await one(candle.top.x+2,candle.top.y-6);assert.notEqual(at.price,candle.high,'magnet is off');
 at=await one(candle.top.x+2,candle.top.y-40,'Control');assert.deepEqual([at.time,at.price],[candle.time,candle.high],'Ctrl snaps while held');
 await magnet.click();at=await one(candle.top.x+2,candle.top.y-6);assert.deepEqual([at.time,at.price],[candle.time,candle.high],'weak magnet close by');at=await one(candle.top.x+2,candle.top.y-40);assert.notEqual(at.price,candle.high,'weak magnet leaves distant points alone');
 await magnet.click();at=await one(candle.bottom.x-1,candle.bottom.y+60);assert.deepEqual([at.time,at.price],[candle.time,candle.low],'strong magnet');await magnet.click();
 // Arrow keys: one candle sideways, one price step up, ten with Shift.
 await choose('trendline');await press({x:300,y:420},{x:520,y:310});const before=await last(),times=await body.evaluate(()=>window.fixtureChart.displayedRows().map(r=>r.time)),step=times.at(-1)-times.at(-2);await page.keyboard.press('ArrowRight');let now=await last();assert.deepEqual(now.points.map(v=>v.time),before.points.map(v=>v.time+step));assert.deepEqual(now.points.map(v=>v.price),before.points.map(v=>v.price));
 await page.keyboard.press('Shift+ArrowUp');now=await last();now.points.forEach((v,i)=>assert.ok(Math.abs(v.price-before.points[i].price-.1)<1e-6));await page.keyboard.press('Control+z');await page.keyboard.press('Control+z');assert.deepEqual((await last()).points,before.points);
 // A trendline prolonged to the right edge.
 await f.locator('#floating-settings').click();assert.equal(await f.locator('#draw-fill').isVisible(),false,'a line has no fill setting');assert.equal(await f.locator('[data-drawing-tab="levels"]').isVisible(),false);await f.locator('#draw-extend').selectOption('right');await f.locator('#drawing-dialog .dialog-close').click();assert.equal((await last()).style.extension,'right');
 // Fibonacci levels: change, add, remove, labels; kept after a reload and as the tool default.
 await choose('fibonacci');await press({x:330,y:440},{x:600,y:240});await f.locator('#floating-settings').click();assert.equal(await f.locator('[data-drawing-tab="levels"]').getAttribute('aria-selected'),'true');
 const line=value=>f.locator('#fib-levels>div').filter({has:f.locator('[aria-label="Show level '+value+'"]')});assert.equal(await f.locator('#fib-levels>div').count(),12);await line('0.236').locator('[type=checkbox]').uncheck();await line('1.618').locator('[type=checkbox]').check();await line('0.5').locator('[type=number]').fill('0.65');await line('0.5').locator('[type=number]').press('Tab');await line('0.65').locator('[type=color]').fill('#ff00ff');await line('4.236').locator('button').click();await f.locator('#fib-add').click();await f.locator('#fib-labels').selectOption('level');
 if(shots)await page.screenshot({path:path.join(shots,'fib-settings.png')});
 const levels=(await last()).style.levels,on=levels.filter(l=>l.on).map(l=>l.value).sort((a,b)=>a-b);assert.deepEqual(on,[0,.382,.618,.65,.786,1,1.618,4.118]);assert.equal(levels.find(l=>l.value===.65).color,'#ff00ff');assert.ok(!levels.some(l=>l.value===4.236));
 await f.locator('[data-drawing-tab="style"]').click();await f.locator('#drawing-save-default').click();await f.locator('#drawing-dialog .dialog-close').click();const saved=await rows();
 await page.waitForFunction(()=>JSON.parse(localStorage.getItem('psp-private-chart-preferences-v1:owner')).drawingDefaults.fibonacci?.style.levels?.length===12);await f.locator('.drawing-note').filter({hasText:'Cloud saved'}).waitFor({state:'attached'});
 await page.reload();await w.ready(1);await body.evaluate(()=>new Promise(r=>{const t=setInterval(()=>{if(window.fixtureDraw?.ready()&&window.fixtureDraw.rows().length){clearInterval(t);r();}},50);}));const plain=list=>list.map(r=>({id:r.id,kind:r.kind,color:r.color,points:r.points,extension:r.style?.extension??'none',levels:r.style?.levels??null,labels:r.style?.levelLabels??null}));assert.deepEqual(plain(await rows()),plain(saved),'everything is the same after a reload');
 await choose('fibonacci');await press({x:200,y:440},{x:260,y:240});assert.deepEqual((await last()).style.levels,levels,'a new one uses the saved default');
 // Typing on the chart never triggers chart shortcuts.
 await choose('text');await page.mouse.click(X(400),Y(200));await page.keyboard.type('Delete me? No');await page.keyboard.press('Backspace');await page.keyboard.press('Enter');assert.equal((await last()).style.text,'Delete me? N');await page.keyboard.press('Backspace');assert.ok((await last()).kind!=='text','Backspace removes the selected drawing');
 assert.deepEqual(w.errors,[]);await w.context.close();
 // Moving across a weekend keeps the distance in candles.
 const gap=3*86400,t=await openWorkspace(browser,{frontendRoot:'.',renderWorkspace,viewport:{width:1280,height:800},theme:'dark',bars:(name,interval,count,now)=>{const {fixtureBars}=t0;const rows=fixtureBars(name,interval,count,now);rows.slice(0,-50).forEach(r=>{r.openTime=new Date(Date.parse(r.openTime)-gap*1000).toISOString();});return rows;}});await t.ready(1);
 box=await t.pane(1).locator('#chart').boundingBox();await t.body(1).evaluate(()=>document.querySelector('[data-drawing="trendline"]').click());const spots=await t.body(1).evaluate(()=>{const all=window.fixtureChart.displayedRows(),a=all.at(-44),b=all.at(-30);return [window.fixtureChart.project({time:a.time,price:a.close}),window.fixtureChart.project({time:b.time,price:b.close})];});
 for(const s of spots)await page_click(t.page,X(s.x),Y(s.y));async function page_click(q,x,y){await q.mouse.move(x,y);await q.mouse.click(x,y);}
 const index=()=>t.body(1).evaluate(()=>{const times=window.fixtureChart.displayedRows().map(r=>r.time);return window.fixtureDraw.rows()[0].points.map(p=>{let i=times.findIndex(v=>v>p.time)-1;return i+(p.time-times[i])/(times[i+1]-times[i]);});}),first=await index();for(let i=0;i<12;i++)await t.page.keyboard.press('ArrowLeft');const second=await index();second.forEach((v,i)=>assert.ok(Math.abs(first[i]-v-12)<.02,'moved exactly twelve candles '+first+' '+second));assert.deepEqual(t.errors,[]);await t.context.close();
 console.log('PASS drawing interaction: press-drag, square, magnets, arrow keys, levels, defaults, text entry and weekends');
}finally{await browser.close();}
