// Long/short position tools through the real shell, chart and drawing bridge. Candles, contract values and sign-in are fixtures.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {openWorkspace} from './workspace-evidence-fixture.mjs';
const {chromium}=await import(process.env.FIXTURE_PLAYWRIGHT||'playwright'),backend=process.env.BACKEND_ROOT||'backend-candidate',out=path.resolve(process.env.EVIDENCE_DIR||'evidence');
const {renderWorkspace}=await import(pathToFileURL(path.resolve(backend,'api/private-chart.mjs')));await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.FIXTURE_CHROMIUM?{executablePath:process.env.FIXTURE_CHROMIUM}:{})});
const near=(a,b,e=1e-6)=>Math.abs(a-b)<=e;
async function setup(viewport={width:1440,height:900},theme='dark'){
 const w=await openWorkspace(browser,{frontendRoot:'.',renderWorkspace,viewport,theme,prefs:{}});await w.ready(1);
 const f=w.pane(1),page=w.page,body=w.body(1),area=f.locator('#chart');
 const t={w,f,page,body,area,
  rows:()=>body.evaluate(()=>window.fixtureDraw.rows()),
  row:async i=>(await t.rows()).at(i??-1),
  px:async row=>{const o=await area.boundingBox(),p=await body.evaluate((_,points)=>points.map(v=>window.fixtureChart.project(v)),row.points);return p.map(v=>({x:o.x+v.x,y:o.y+v.y}));},
  range:()=>body.evaluate(()=>window.fixtureNative.timeScale().getVisibleLogicalRange()),
  ratio:r=>Math.abs(r.points[1].price-r.points[0].price)/Math.abs(r.points[0].price-r.points[2].price),
  scene:()=>body.evaluate(()=>JSON.parse(document.querySelector('#chart > canvas[data-positions]')?.dataset.positions??'{}')),
  async tool(kind){await f.locator('[data-tool-group]').evaluateAll((all,kind)=>{const group=document.querySelector('[data-drawing="'+kind+'"]').closest('.tool-menu').id.slice(6);all.find(b=>b.dataset.toolGroup===group).click();},kind);await f.locator('.tool-menu [data-drawing="'+kind+'"]').click();},
  async drag(from,to,steps=8){await page.mouse.move(from.x,from.y);await page.mouse.down();await page.mouse.move(to.x,to.y,{steps});await page.mouse.up();},
  async field(label,value){const x=f.locator('#position-dialog').getByLabel(label,{exact:true});await x.fill(String(value));await x.press('Tab');},
  async settings(){await f.locator('#floating-settings').click();await f.locator('#position-dialog').waitFor();},
  async ok(){await f.locator('#position-dialog').getByRole('button',{name:'OK',exact:true}).click();await f.locator('#position-dialog').waitFor({state:'detached'});}};
 return t;
}
try{
 const t=await setup(),{f,page,body,area}=t;await body.evaluate(async()=>{for(let i=0;i<200&&!window.fixtureChart.contract()?.tick;i++)await new Promise(r=>setTimeout(r,25));});
 const o=await area.boundingBox(),view=await t.range();
 for(const [kind,dir,x] of [['long-position',1,o.x+320],['short-position',-1,o.x+760]]){
  const count=(await t.rows()).length,y=o.y+o.height*.45;await t.tool(kind);
  // Live preview before the click, one click to place.
  await page.mouse.move(x,y,{steps:4});await body.evaluate(async()=>{for(let i=0;i<60;i++){if(Object.hasOwn(JSON.parse(document.querySelector('#chart > canvas[data-positions]')?.dataset.positions??'{}'),'preview'))return;await new Promise(r=>setTimeout(r,20));}throw Error('no live preview');});assert.equal((await t.rows()).length,count,'the preview stores nothing');
  await page.mouse.click(x,y);let row=await t.row();assert.equal((await t.rows()).length,count+1,kind+' is placed with one click');assert.equal(row.kind,kind);
  const p=await t.px(row);assert.ok(near(p[0].x,x,1.5)&&near(p[0].y,y,1.5),'the entry is exactly at the cursor '+JSON.stringify([kind,x,y,p[0],row.points]));assert.ok(dir*(row.points[1].price-row.points[0].price)>0&&dir*(row.points[0].price-row.points[2].price)>0);assert.ok(near(t.ratio(row),2,.02));assert.ok(p[1].x-p[0].x>60,'a visible default duration');
  assert.ok(row.points.every(v=>near(v.price*100,Math.round(v.price*100),1e-6)),'prices follow the instrument tick');
  // Risk/reward of 1:1, 1:2 and 1:3 through the dedicated settings.
  for(const rr of [1,2,3]){await t.settings();await t.field('Risk/reward',rr);await t.ok();row=await t.row();assert.ok(near(t.ratio(row),rr,.01),kind+' 1:'+rr);}
  // Independent handles.
  let q=await t.px(row),before=structuredClone(row);await t.drag({x:(q[0].x+q[1].x)/2,y:q[1].y},{x:(q[0].x+q[1].x)/2+40,y:q[1].y+dir*30});row=await t.row();assert.notEqual(row.points[1].price,before.points[1].price);assert.equal(row.points[1].time,before.points[1].time,'a target drag never changes time');assert.deepEqual([row.points[0],row.points[2]],[before.points[0],before.points[2]]);
  q=await t.px(row);before=structuredClone(row);await t.drag({x:q[0].x,y:q[2].y},{x:q[0].x+25,y:q[2].y-dir*12});row=await t.row();assert.notEqual(row.points[2].price,before.points[2].price);assert.equal(row.points[2].time,before.points[2].time);assert.deepEqual(row.points.slice(0,2),before.points.slice(0,2));
  q=await t.px(row);before=structuredClone(row);await t.drag({x:q[1].x,y:q[0].y},{x:q[1].x+70,y:q[0].y+25});row=await t.row();assert.ok(row.points[1].time>before.points[1].time);assert.equal(row.points[1].time,row.points[2].time);assert.deepEqual(row.points.map(v=>v.price),before.points.map(v=>v.price),'resizing never changes a price');assert.equal(row.points[0].time,before.points[0].time);
  q=await t.px(row);before=structuredClone(row);await t.drag({x:(q[0].x+q[1].x)/2+50,y:q[0].y},{x:(q[0].x+q[1].x)/2+50,y:q[0].y-8});row=await t.row();assert.notEqual(row.points[0].price,before.points[0].price,'the entry line moves the entry');assert.deepEqual(row.points.slice(1),before.points.slice(1));
  q=await t.px(row);before=structuredClone(row);const gap=r=>[r.points[1].price-r.points[0].price,r.points[0].price-r.points[2].price];await t.drag({x:(q[0].x+q[1].x)/2,y:(q[0].y+q[1].y)/2+dir*4},{x:(q[0].x+q[1].x)/2-60,y:(q[0].y+q[1].y)/2+dir*4+22});row=await t.row();assert.ok(gap(row).every((v,i)=>near(v,gap(before)[i],1e-6)),'moving the position keeps its risk/reward');assert.notEqual(row.points[0].price,before.points[0].price);assert.equal(row.points[1].time-row.points[0].time,before.points[1].time-before.points[0].time);
  // The stop cannot cross the entry.
  q=await t.px(row);before=structuredClone(row);await t.drag({x:q[0].x,y:q[2].y},{x:q[0].x,y:q[1].y});row=await t.row();assert.ok(dir*(row.points[0].price-row.points[2].price)>0,'an invalid drag never produces zero or negative risk');await page.keyboard.press('Control+z');assert.deepEqual((await t.row()).points,before.points,'undo');
  await page.keyboard.press('Control+Shift+Z');await page.keyboard.press('Control+z');
 }
 const shown=await t.range();assert.ok(near(shown.from,view.from,1.01)&&near(shown.to-shown.from,view.to-view.from,.01),'dragging positions never pans the chart');
 // Sizing: 10,000 account, 1% risk, entry 3690, stop 3686, contract 100: 100 / (4 * 100) = 0.25 lots.
 await t.settings();const dialog=f.locator('#position-dialog');await t.field('Stop level',3800);await t.field('Profit level',3600);await t.field('Entry price',3690);await t.field('Stop level',3694);await t.field('Profit level',3678);
 assert.match(await dialog.locator('.position-summary').innerText(),/0\.25 lots of 100[\s\S]*300\.00 USD → balance 10,300\.00 USD[\s\S]*−100\.00 USD → balance 9,900\.00 USD/);
 assert.equal(await dialog.getByLabel('Profit level ticks').inputValue(),'1200');assert.equal(await dialog.getByLabel('Stop level ticks').inputValue(),'400');
 await t.field('Leverage',5);assert.match(await dialog.locator('.position-summary').innerText(),/0\.13 lots of 100 · limited by leverage/);await t.field('Leverage','');
 await t.field('Stop level',3680);assert.match(await dialog.getByRole('status').innerText(),/stop must be above the entry/);assert.equal(await dialog.getByLabel('Stop level',{exact:true}).inputValue(),'3694','an invalid level is refused');
 await t.field('Risk',250);assert.match(await dialog.getByRole('status').innerText(),/within the account size/);
 await dialog.getByLabel('Risk type').selectOption('money');assert.equal(await dialog.getByLabel('Risk',{exact:true}).inputValue(),'100','percent converts to the same money');await t.field('Risk',250);assert.match(await dialog.locator('.position-summary').innerText(),/0\.62 lots/);
 await t.field('Stop level ticks',500);assert.equal(await dialog.getByLabel('Stop level',{exact:true}).inputValue(),'3695');await page.screenshot({path:path.join(out,'position-settings.png')});
 const undoRows=JSON.stringify(await t.rows());await dialog.getByRole('button',{name:'Cancel',exact:true}).click();assert.equal(JSON.stringify(await t.rows()),undoRows,'cancel stores nothing');
 // Style, template, default, compact and hidden statistics.
 await area.focus?.().catch(()=>{});let row=await t.row(),q=await t.px(row);await page.mouse.dblclick((q[0].x+q[1].x)/2,(q[0].y+q[1].y)/2);await dialog.waitFor();assert.equal(await dialog.getByRole('tab',{name:'Inputs'}).getAttribute('aria-selected'),'true','double-click opens the position settings');
 await dialog.getByRole('tab',{name:'Style'}).click();await dialog.getByLabel('Target color').fill('#2266ee');await dialog.getByLabel('Line thickness').selectOption('3');await dialog.getByLabel('Compact statistics').check();
 await dialog.getByRole('button',{name:'Save as…'}).click();await dialog.getByLabel('Template name').fill('Gold plan');await dialog.getByRole('button',{name:'Save',exact:true}).click();await dialog.getByText('Template saved.').waitFor();await t.ok();
 row=await t.row();assert.equal(row.style.position.targetColor,'#2266ee');assert.equal(row.style.position.compact,true);assert.equal(row.style.borderWidth,3);
 await t.settings();await dialog.getByRole('button',{name:'Reset',exact:true}).click();await t.ok();assert.equal((await t.row()).style?.position?.targetColor,undefined);await t.settings();await dialog.getByLabel('Position template').selectOption({label:'Gold plan'});await dialog.getByRole('button',{name:'Set as default'}).click();await t.ok();assert.equal((await t.row()).style.position.targetColor,'#2266ee');
 // Visibility by timeframe.
 await t.settings();await dialog.getByRole('tab',{name:'Visibility'}).click();await dialog.getByLabel('Show on 5m',{exact:true}).uncheck();await t.ok();const id=(await t.row()).id;
 const go=async tf=>{await f.locator('[data-resolution="'+tf+'"]').first().click();await f.locator('#displayed-timeframe[data-displayed-resolution="'+tf+'"]').waitFor();await page.waitForTimeout(250);};
 const stored=JSON.stringify((await t.rows()).map(r=>r.points));await go('5');assert.ok(!Object.hasOwn(await t.scene(),id),'hidden on the excluded timeframe');
 for(const tf of ['15','60','240','D','1']){await go(tf);assert.equal(JSON.stringify((await t.rows()).map(r=>r.points)),stored,'time and price stay fixed on '+tf);assert.ok(await body.evaluate(()=>{const c=window.fixtureChart,rows=c.displayedRows(),price=rows.at(-1).close,x=time=>c.project({time,price}).x;return [2,9,20].every(k=>{const a=rows.at(-k-1).time,b=rows.at(-k).time;return Math.abs(x((a+b)/2)-(x(a)+x(b))/2)<.6&&x(b)-x(a)>1;});}),'a time between two candles is drawn between them on '+tf);}
 // Lock, duplicate, hide, delete.
 await body.evaluate((_,id)=>{const s=document.getElementById('draw-select');s.value=id;s.dispatchEvent(new Event('change'));},id);await f.locator('#floating-lock').click();row=(await t.rows()).find(r=>r.id===id);q=await t.px(row);await t.drag({x:q[0].x,y:q[1].y},{x:q[0].x,y:q[1].y+20});assert.deepEqual((await t.rows()).find(r=>r.id===id).points,row.points,'a locked position does not move');await f.locator('#floating-lock').click();
 const total=(await t.rows()).length;await f.locator('#floating-copy').click();assert.equal((await t.rows()).length,total+1);await f.locator('#floating-delete').click();assert.equal((await t.rows()).length,total);
 // Refresh keeps every position and its settings.
 await page.waitForTimeout(500);const saved=JSON.stringify(await t.rows());await page.reload();await t.w.ready(1);await body.evaluate(async()=>{for(let i=0;i<200&&!window.fixtureDraw?.rows().length;i++)await new Promise(r=>setTimeout(r,25));});const back=await t.rows();assert.deepEqual(back.map(r=>[r.id,r.points,r.color]),JSON.parse(saved).map(r=>[r.id,r.points,r.color]));assert.equal(back.find(r=>r.id===id).style.position.targetColor,'#2266ee');
 // The saved default applies to the next position, in the other direction too.
 await t.tool('long-position');await page.mouse.click(o.x+420,o.y+o.height*.55);assert.equal((await t.row()).style.position.targetColor,'#2266ee');assert.deepEqual(t.w.errors,[]);await t.w.context.close();

 // Labels never overlap and never leave the pane: edges, tiny positions, phone and a short window.
 for(const [name,viewport,theme] of [['desktop',{width:1440,height:900},'dark'],['phone',{width:390,height:844},'light'],['short',{width:1100,height:430},'dark']]){
  const s=await setup(viewport,theme),b=await s.area.boundingBox(),pane=await s.body.evaluate(()=>window.fixtureChart.paneBounds());
  for(const [fx,fy,kind] of [[.05,.08,'long-position'],[.7,.9,'long-position'],[.6,.1,'short-position'],[.02,.5,'short-position'],[.9,.5,'long-position']]){
   await s.tool(kind);await s.page.mouse.click(b.x+pane.width*fx,b.y+pane.height*fy);const r=await s.row();if(!r||r.kind!==kind)continue;await s.page.waitForTimeout(80);const layout=(await s.scene())[r.id];if(!layout)continue;const boxes=Object.values(layout);
   for(const [x,y,w,h] of boxes)assert.ok(x>=0&&y>=0&&x+w<=pane.width+1&&y+h<=pane.height+1,name+' label inside the pane '+JSON.stringify({layout,pane,fx,fy,kind}));
   for(let i=0;i<3;i++)for(let j=i+1;j<3;j++){const [a,c]=[boxes[i],boxes[j]];assert.ok(a[1]+a[3]<=c[1]+1||c[1]+c[3]<=a[1]+1,name+' labels do not overlap '+JSON.stringify(layout));}
   await s.page.keyboard.press('Delete');}
  assert.deepEqual(s.w.errors,[]);await s.w.context.close();}

 // Representative picture: both directions on the loaded chart.
 const s=await setup({width:1600,height:950}),b=await s.area.boundingBox();await s.body.evaluate(async()=>{for(let i=0;i<200&&!window.fixtureChart.contract()?.tick;i++)await new Promise(r=>setTimeout(r,25));});
 const at=fraction=>s.body.evaluate((_,fraction)=>{const c=window.fixtureChart,r=window.fixtureNative.timeScale().getVisibleLogicalRange(),row=c.displayedRows()[Math.round(r.from+(r.to-r.from)*fraction)];return c.project({time:row.time,price:(row.open+row.close)/2});},fraction);
 for(const [kind,fraction] of [['short-position',.12],['long-position',.66]]){const p=await at(fraction);await s.tool(kind);await s.page.mouse.click(b.x+p.x,b.y+p.y);}
 await s.page.waitForTimeout(200);const outcomes=await s.body.evaluate(()=>window.fixtureDraw.rows().map(r=>{const C=window.PSPChartCore,t=C.positionTradeMetrics(r.kind,r.points),from=r.points[0].time,to=r.points[1].time;return C.positionOutcome(r.kind,t,from,to,window.fixtureChart.candlesBetween(from,to));}));assert.ok(outcomes.every(x=>['target','stop','open'].includes(x?.state)),'both positions report a simulated result '+JSON.stringify(outcomes));
 await s.page.mouse.move(b.x+b.width*.5,b.y+b.height*.15);await s.page.waitForTimeout(300);assert.equal(await s.body.evaluate(()=>document.getElementById('chart').dataset.positionMarkers),'6');await s.page.screenshot({path:path.join(out,'position-tools.png')});await s.w.context.close();
 console.log('PASS long and short position tools: placement, handles, sizing, settings, templates, timeframes, persistence and label layout');
}finally{await browser.close();}
