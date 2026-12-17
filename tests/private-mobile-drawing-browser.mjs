// Drawing and settings with real touch events on a phone screen.
import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {openWorkspace} from './workspace-evidence-fixture.mjs';
const {chromium}=await import(process.env.FIXTURE_PLAYWRIGHT||'playwright'),backend=process.env.BACKEND_ROOT||'backend-candidate',shots=process.env.DRAWING_SHOTS||'';
const {renderWorkspace}=await import(pathToFileURL(path.resolve(backend,'api/private-chart.mjs')));
const browser=await chromium.launch({headless:true,...(process.env.FIXTURE_CHROMIUM?{executablePath:process.env.FIXTURE_CHROMIUM}:{})});
try{for(const viewport of [{width:390,height:844},{width:844,height:390}]){
 const w=await openWorkspace(browser,{frontendRoot:'.',renderWorkspace,viewport,theme:'dark',contextOptions:{hasTouch:true,isMobile:true,deviceScaleFactor:2}});await w.ready(1);await w.hourly(1);
 const f=w.pane(1),body=w.body(1),page=w.page,cdp=await page.context().newCDPSession(page),box=await f.locator('#chart').boundingBox(),rows=()=>body.evaluate(()=>window.fixtureDraw.rows()),px=()=>body.evaluate(()=>window.fixtureDraw.rows().at(-1).points.map(p=>window.fixtureChart.project(p)));
 const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:box.x+x,y:box.y+y}]}),swipe=async(a,b)=>{await touch('touchStart',...a);for(let i=1;i<=6;i++)await touch('touchMove',a[0]+(b[0]-a[0])*i/6,a[1]+(b[1]-a[1])*i/6);await touch('touchEnd');await page.waitForTimeout(400);},tap=async(x,y)=>{await touch('touchStart',x,y);await touch('touchEnd');await page.waitForTimeout(400);};
 const choose=kind=>body.evaluate((_,k)=>document.querySelector('[data-drawing="'+k+'"]').click(),kind),near=(a,b,t=2)=>assert.ok(Math.abs(a.x-b[0])<=t&&Math.abs(a.y-b[1])<=t,JSON.stringify(a)+' is not at '+b),W=await body.evaluate(()=>window.fixtureChart.paneBounds());
 const x1=Math.round(W.width*.25),x2=Math.round(W.width*.7),y1=Math.round(W.height*.75),y2=Math.round(W.height*.4),view=()=>body.evaluate(()=>window.fixtureNative.timeScale().getVisibleLogicalRange().from);
 // The rail buttons are reachable with a finger.
 const button=await f.locator('.drawing-rail [data-drawing="trendline"]').boundingBox();assert.ok(button.width>=32&&button.height>=32,'finger size '+JSON.stringify(button));
 for(const kind of ['trendline','rectangle','fibonacci','price-range']){await choose(kind);const before=await view();await swipe([x1,y1],[x2,y2]);const r=(await rows()).at(-1);assert.equal(r?.kind,kind,kind+' by one swipe');const p=await px();near(p[0],[x1,y1]);near(p[1],[x2,y2]);assert.equal(await view(),before,'the chart does not scroll while drawing');}
 // Two taps work as well, and the end can be dragged with a finger that is not exact.
 await choose('trendline');await tap(x1,y1-40);await tap(x2,y2-20);assert.equal((await rows()).length,5);let p=await px();near(p[1],[x2,y2-20]);const over=await body.evaluate((_,p)=>{const c=document.getElementById('chart').getBoundingClientRect();return document.elementFromPoint(c.left+p.x,c.top+p.y)?.closest('#chart')!==null;},p[1]);assert.ok(over,'nothing covers the handle');await swipe([p[1].x+5,p[1].y-4],[x2-50,y2+20]);p=await px();near(p[1],[x2-50,y2+20],2);
 // Settings of the selected drawing fit the screen and work.
 await f.locator('#floating-settings').tap();const dialog=await f.locator('#drawing-dialog').boundingBox();assert.ok(dialog.x>=0&&dialog.x+dialog.width<=viewport.width&&dialog.y>=0&&dialog.y+dialog.height<=viewport.height,JSON.stringify(dialog));await f.locator('#draw-width').selectOption('3');await f.locator('#drawing-dialog .dialog-close').tap();assert.equal((await rows()).at(-1).style.borderWidth,3);
 if(shots)await page.screenshot({path:path.join(shots,'phone-'+viewport.width+'.png')});
 await body.evaluate(()=>{const s=document.getElementById('draw-select');s.value=window.fixtureDraw.rows().find(r=>r.kind==='fibonacci').id;s.dispatchEvent(new Event('change'));});await f.locator('#floating-settings').tap();await f.locator('#fib-levels [aria-label="Show level 0.236"]').tap();assert.equal((await rows()).find(r=>r.kind==='fibonacci').style.levels.find(l=>l.value===.236).on,false);assert.equal(await body.evaluate(()=>{const d=document.querySelector('#drawing-dialog .settings-content');return d.scrollWidth<=d.clientWidth+1;}),true,'no sideways scrolling');await f.locator('#drawing-dialog .dialog-close').tap();
 // Text: the keyboard field opens inside the screen.
 await choose('text');await tap(x2,y1);const field=await f.locator('.chart-text-entry').boundingBox();assert.ok(field.x>=0&&field.x+field.width<=viewport.width);await page.keyboard.type('Entry');await page.keyboard.press('Enter');assert.equal((await rows()).at(-1).style.text,'Entry');
 await f.locator('#floating-delete').tap();assert.notEqual((await rows()).at(-1).kind,'text');
 // Panning still works when no tool is active.
 await body.evaluate(()=>{const s=document.getElementById('draw-select');s.value='';s.dispatchEvent(new Event('change'));});const from=await view();await swipe([W.width*.5,12],[W.width*.5+90,14]);await page.waitForTimeout(300);assert.notEqual(await view(),from,'one finger scrolls the chart');
 assert.deepEqual(w.errors,[]);await w.context.close();}
 console.log('PASS phone drawing, handles, settings, levels, text and panning by touch');
}finally{await browser.close();}
