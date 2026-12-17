// Gold-only symbol choice, the owner's default look and straight lines with Shift, through the real shell and chart.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {openWorkspace} from './workspace-evidence-fixture.mjs';
delete process.env.PSP_CHART_SYMBOLS;
const {chromium}=await import(process.env.FIXTURE_PLAYWRIGHT||'playwright'),backend=process.env.BACKEND_ROOT||'backend-candidate',out=path.resolve(process.env.EVIDENCE_DIR||'evidence');
const {renderWorkspace}=await import(pathToFileURL(path.resolve(backend,'api/private-chart.mjs')));await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.FIXTURE_CHROMIUM?{executablePath:process.env.FIXTURE_CHROMIUM}:{})});
const layout={id:'euro',name:'Euro',symbol:'EURUSD',resolution:'60',chartType:'candles',theme:'dark',settings:{},indicators:[],range:null};
try{
 const w=await openWorkspace(browser,{frontendRoot:'.',renderWorkspace,viewport:{width:1440,height:900},theme:undefined,prefs:{theme:undefined,watchlists:[{id:'mix',name:'Mixed',symbols:['XAUUSD','EURUSD','BTCUSD']}],activeWatchlist:'mix',layouts:[layout]}});await w.ready(1);
 const f=w.pane(1),page=w.page,body=w.body(1),area=f.locator('#chart'),box=await area.boundingBox();
 // Default look without any saved choice.
 const look=await body.evaluate(()=>{const o=window.fixtureNative.options();return {theme:document.body.dataset.theme,background:o.layout.background.color,vertical:o.grid.vertLines.visible,horizontal:o.grid.horzLines.visible,countdown:document.getElementById('countdown-visible').checked};});
 assert.deepEqual(look,{theme:'dark',background:'#15171b',vertical:false,horizontal:false,countdown:true});assert.equal(await page.evaluate(()=>document.body.dataset.theme),'dark');
 // Only Gold can be chosen anywhere.
 await body.evaluate(async()=>{for(let i=0;i<200&&!/instruments/.test(document.getElementById('catalogue-status').textContent);i++)await new Promise(r=>setTimeout(r,25));});
 assert.deepEqual(await body.evaluate(()=>[...document.getElementById('symbol').options].map(o=>o.value)),['XAUUSD']);assert.deepEqual(await body.evaluate(()=>[...document.querySelectorAll('#symbol-results [data-symbol]')].map(b=>b.dataset.symbol)),['XAUUSD']);
 assert.equal(await f.locator('#compare-top').isVisible(),false);await f.locator('#watch-open').click();assert.deepEqual(await f.locator('#watch-rows [data-watch-symbol]').evaluateAll(a=>a.map(x=>x.dataset.watchSymbol)),['XAUUSD'],'other saved symbols are not shown');assert.equal(await f.locator('#watch-add-symbol').isVisible(),false);await f.locator('#side-close').click();
 await body.evaluate(()=>{document.getElementById('layout-select').value='euro';document.getElementById('layout-load').click();});assert.equal(await body.evaluate(()=>document.getElementById('symbol').value),'XAUUSD','a saved layout of another symbol does not open');
 await w.hourly(1);
 // Shift: level, upright and diagonal lines while drawing.
 const px=()=>body.evaluate(()=>window.fixtureDraw.rows().at(-1).points.map(p=>window.fixtureChart.project(p))),row=()=>body.evaluate(()=>window.fixtureDraw.rows().at(-1)),tool=async kind=>{const rail=f.locator('.drawing-rail > [data-drawing="'+kind+'"], .drawing-rail [data-drawing="'+kind+'"].icon-control');if(await rail.count()){await rail.first().click();return;}const group=await body.evaluate((_,kind)=>document.querySelector('[data-drawing="'+kind+'"]').closest('.tool-menu').id.slice(6),kind);await f.locator('[data-tool-group="'+group+'"]').first().click();await f.locator('.tool-menu [data-drawing="'+kind+'"]').click();};
 const start={x:box.x+420,y:box.y+380},draw=async(kind,dx,dy,shift)=>{await tool(kind);await page.mouse.click(start.x,start.y);if(shift)await page.keyboard.down('Shift');await page.mouse.move(start.x+dx/2,start.y+dy/2,{steps:3});await page.mouse.move(start.x+dx,start.y+dy,{steps:3});await page.mouse.click(start.x+dx,start.y+dy);if(shift)await page.keyboard.up('Shift');return px();};
 for(const kind of ['trendline','ray','arrow']){
  let p=await draw(kind,260,34,true),r=await row();assert.equal(r.kind,kind);assert.equal(r.points[0].price,r.points[1].price,kind+' is exactly level');assert.ok(Math.abs(p[1].x-p[0].x-260)<2);
  p=await draw(kind,-22,-190,true);r=await row();assert.equal(r.points[0].time,r.points[1].time,kind+' is exactly upright');assert.ok(Math.abs(p[0].y-p[1].y-190)<2);
  p=await draw(kind,170,-140,true);assert.ok(Math.abs(Math.abs(p[1].x-p[0].x)-Math.abs(p[1].y-p[0].y))<1.5,kind+' is diagonal '+JSON.stringify(p));
  p=await draw(kind,200,47,false);assert.ok(Math.abs(p[1].y-p[0].y-47)<2,'without Shift the line stays free');}
 // Dragging one end, with Shift pressed and released without moving the mouse.
 await body.evaluate(()=>{const s=document.getElementById('draw-select');s.value=window.fixtureDraw.rows().at(-1).id;s.dispatchEvent(new Event('change'));});let p=await px();const end={x:box.x+p[1].x,y:box.y+p[1].y};await page.mouse.move(end.x,end.y);await page.mouse.down();await page.mouse.move(end.x+50,end.y-30,{steps:5});await page.keyboard.down('Shift');await page.mouse.up();await page.keyboard.up('Shift');let r=await row();assert.equal(r.points[0].price,r.points[1].price,'Shift during a drag levels the line');
 await tool('trendline');await page.mouse.click(start.x,start.y+60);await page.mouse.move(start.x+200,start.y+80,{steps:3});await page.keyboard.down('Shift');await page.waitForTimeout(80);await page.screenshot({path:path.join(out,'shift-line.png')});await page.mouse.click(start.x+200,start.y+80);await page.keyboard.up('Shift');r=await row();assert.equal(r.points[0].price,r.points[1].price);
 assert.deepEqual(w.errors,[]);await w.context.close();
 // A saved light theme with grid stays as chosen.
 const l=await openWorkspace(browser,{frontendRoot:'.',renderWorkspace,viewport:{width:1200,height:800},theme:'light',prefs:{chartView:{grid:true,verticalGrid:true,countdown:true}}});await l.ready(1);assert.deepEqual(await l.body(1).evaluate(()=>[document.body.dataset.theme,window.fixtureNative.options().grid.vertLines.visible,document.getElementById('countdown-visible').checked]),['light',true,true]);assert.deepEqual(l.errors,[]);await l.context.close();
 console.log('PASS Gold-only symbols, default dark look without grid, and straight lines with Shift');
}finally{await browser.close();}
