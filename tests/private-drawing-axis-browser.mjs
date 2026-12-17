// Real renderer, price scale and owner drawing bridge. All network data is a fixture.
import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {openWorkspace} from './workspace-evidence-fixture.mjs';
const {chromium}=await import(process.env.FIXTURE_PLAYWRIGHT||'playwright');
const {renderWorkspace}=await import(pathToFileURL(path.resolve(process.env.BACKEND_ROOT||'backend-candidate','api/private-chart.mjs')));
const browser=await chromium.launch({headless:true,...(process.env.FIXTURE_CHROMIUM?{executablePath:process.env.FIXTURE_CHROMIUM}:{})});
function observeAxis(){
 const native=CanvasRenderingContext2D.prototype.fillText,history=new WeakMap();
 CanvasRenderingContext2D.prototype.fillText=function(text,x,y,...args){
  if(this.canvas.clientWidth<190&&this.canvas.clientHeight>100){
   const stamp=document.timeline.currentTime;
   if(history.get(this.canvas)?.stamp!==stamp)history.set(this.canvas,{stamp,rows:[]});
   history.get(this.canvas).rows.push({text,y:new DOMPoint(x,y).matrixTransform(this.getTransform()).y/devicePixelRatio,ink:this.fillStyle});
  }
  return native.call(this,text,x,y,...args);
 };
 window.painted=()=>[...document.querySelectorAll('#chart canvas')].map(c=>history.get(c)?.rows??[]).sort((a,b)=>b.length-a.length)[0];
}
const htmlPatch=h=>h.replace('const countdownAxisViews=[', '('+observeAxis.toString()+')();window.axis=()=>combinedAxisViews.filter(v=>v.visible()).map(v=>({text:v.text(),y:v.coordinate(),color:v.backColor(),ink:v.textColor()}));const countdownAxisViews=[');
try{
 const w=await openWorkspace(browser,{frontendRoot:'.',renderWorkspace,htmlPatch,viewport:{width:1440,height:900},theme:'dark'});
 await w.ready(1);await w.hourly(1);
 const {page}=w,f=w.pane(1),body=w.body(1),o=await f.locator('#chart').boundingBox(),mouse=page.mouse;
 const move=(x,y)=>mouse.move(o.x+x,o.y+y,{steps:3}),click=(x,y)=>mouse.click(o.x+x,o.y+y);
 const choose=k=>body.evaluate((_,kind)=>document.querySelector('[data-drawing="'+kind+'"]').click(),k);
 const read=()=>body.evaluate(async()=>{
  for(let i=0;i<4;i++)await new Promise(r=>requestAnimationFrame(r));
  const views=window.axis(),c=window.fixtureChart;
  return {rows:window.fixtureDraw.rows(),labels:views.filter(v=>!v.text.includes(':')),clock:views.find(v=>v.text.includes(':')),paint:window.painted(),positions:+document.querySelector('#chart').dataset.positionMarkers,step:c.priceStep(),digits:c.presentationDigits(),last:c.displayedRows().at(-1).close};
 });
 const prices=(points,step=.01,digits=2)=>points.map(p=>(Math.round(p.price/step)*step).toFixed(digits)).sort();
 const assertLabels=(state,expected=prices(state.rows.at(-1).points,state.step,state.digits))=>{
  assert.deepEqual(state.labels.map(v=>v.text).sort(),expected);
  for(const l of state.labels)assert.ok(state.paint.some(p=>p.text===l.text&&p.ink===l.ink),'painted '+l.text);
 };
 const clear=async()=>{await body.evaluate(()=>window.fixtureDraw.bulk('remove'));assert.equal((await read()).labels.length,0);};
 const patch=style=>body.evaluate((_,style)=>{const d=window.fixtureDraw;return d.patch(d.rows().at(-1).id,{style});},style);
 const place=async(kind,...points)=>{await choose(kind);for(const [x,y] of points){await move(x,y);await click(x,y);}return read();};
 await choose('rectangle');await move(310,450);await mouse.down();await move(580,275);
 let state=await read();assert.equal(state.labels.length,2);const preview=state.labels;
 await mouse.up();state=await read();assertLabels(state);assert.deepEqual(state.labels,preview);
 const target=state.rows[0].id;
 assert.ok(state.labels.every(v=>v.color===state.rows[0].color));
 await move(580,275);await mouse.down();await move(635,255);
 const resized=(await read()).labels;assert.notEqual(resized[0].text,preview[0].text);assert.equal(resized[1].text,preview[1].text);
 await mouse.up();state=await read();assertLabels(state);assert.deepEqual(state.labels,resized);
 await move(415,255);await mouse.down();await move(445,295);const moved=(await read()).labels;
 await mouse.up();state=await read();assertLabels(state);
 assert.ok(moved.every((v,i)=>v.text!==resized[i].text));assert.deepEqual(state.labels,moved);
 await body.evaluate(()=>window.fixtureDraw.undo());assert.deepEqual((await read()).labels,resized);
 await body.evaluate(()=>window.fixtureDraw.redo());assert.deepEqual((await read()).labels,moved);
 await f.locator('#floating-settings').click();
 const check=f.getByLabel('Show Price Labels',{exact:true});
 assert.ok(await check.isChecked());await check.uncheck();assert.equal((await read()).labels.length,0);
 await f.locator('#drawing-save-default').click();await f.locator('#drawing-dialog .dialog-close').click();
 state=await place('rectangle',[720,460],[855,310]);assert.equal(state.labels.length,0);
 assert.equal(state.rows[1].style.priceLabels,false);
 await body.evaluate((_,id)=>window.fixtureDraw.patch(id,{style:{priceLabels:true}}),target);
 const expected=prices(state.rows[0].points);assertLabels(await read(),expected);
 await page.waitForTimeout(600);await page.reload();await w.ready(1);await w.hourly(1);
 state=await read();assert.equal(state.rows[1].style.priceLabels,false);assertLabels(state,expected);
 assert.equal(await body.evaluate(()=>window.fixtureDraw.getDefaults().rectangle.style.priceLabels),true,'the last choice made for this tool is kept, also after a reload');
 const switchTo=async tf=>{
  await body.evaluate((_,tf)=>{const s=document.getElementById('resolution');s.value=tf;s.dispatchEvent(new Event('change'));},tf);
  await f.locator('#displayed-timeframe[data-displayed-resolution="'+tf+'"]').waitFor({state:'attached'});await w.ready(1);
 };
 await switchTo('240');assertLabels(await read(),expected);await switchTo('60');assertLabels(await read(),expected);
 await body.evaluate((_,id)=>window.fixtureDraw.patch(id,{style:{hidden:true}}),target);
 assert.equal((await read()).labels.length,0);
 await body.evaluate((_,id)=>window.fixtureDraw.patch(id,{style:{hidden:false}}),target);
 assertLabels(await read(),expected);
 await body.evaluate((_,id)=>window.fixtureDraw.erase(id),target);assert.equal((await read()).labels.length,0);
 await clear();
 for(const kind of ['horizontal','horizontal-ray']){
  state=await place(kind,[415,340]);assertLabels(state);const prev=state.labels[0];
  await move(415,340);await mouse.down();await move(415,385);
  const during=(await read()).labels[0];assert.notEqual(during.text,prev.text);await mouse.up();
  state=await read();assertLabels(state);assert.equal(state.labels[0].text,during.text);
  const copy=await body.evaluate(()=>{const d=window.fixtureDraw;return d.duplicate(d.rows()[0].id);});
  assert.equal((await read()).labels.length,1,'identical ticks coalesce');
  await body.evaluate((_,id)=>window.fixtureDraw.erase(id),copy);assertLabels(await read());await clear();
 }
 const project=()=>body.evaluate(()=>{
  const c=window.fixtureChart,[a,b]=window.fixtureDraw.rows()[0].points.map(c.project);
  return c.priceAt(a.y+(c.paneBounds().width-a.x)*(b.y-a.y)/(b.x-a.x));
 });
 for(const kind of ['trendline','extended','ray']){
  state=await place(kind,[300,410],[710,375]);
  if(kind==='trendline'){assertLabels(state);await patch({extension:'right'});}
  const projected=async()=>{const s=await read();assertLabels(s,prices([...s.rows[0].points,{price:await project()}]));};
  await projected();await body.evaluate(()=>window.fixtureNative.timeScale().scrollToPosition(12,false));
  await projected();await body.evaluate(()=>window.fixtureNative.timeScale().applyOptions({barSpacing:10}));
  await projected();await clear();
 }
 for(const kind of ['fibonacci','fib-extension']){
  await place(kind,[320,380],[650,295],...(kind==='fib-extension'?[[780,430]]:[]));
  const levels=[{value:0,color:'#2962ff',on:true},{value:.25,color:'#000000',on:false},{value:.621,color:'#fcee55',on:true},{value:1,color:'#089981',on:true}];
  await patch({levels});
  for(const reverse of [false,true]){
   await patch({reverse});const s=await read(),[a,b,c]=s.rows[0].points.map(v=>v.price);
   const start=c??(reverse?a:b),delta=(c?b-a:a-b)*(reverse?-1:1);
   assertLabels(s,prices(levels.filter(l=>l.on).map(l=>({price:start+delta*l.value}))));
   assert.deepEqual(s.labels.map(l=>l.color).sort(),['#089981','#2962ff','#fcee55']);
   assert.equal(s.labels.find(l=>l.color==='#fcee55').ink,'#000000');
  }
  await clear();
 }
 state=await place('channel',[330,460],[675,410],[675,340]);
 assert.equal(state.labels.length,3);
 for(const [i,y] of [340,375,410].entries())assert.ok(Math.abs(state.labels[i].y-y)<1);
 await clear();
 for(const kind of ['long-position','short-position']){
  state=await place(kind,[420,375]);assert.equal(state.positions,3);assert.equal(state.labels.length,0);
  for(const text of prices(state.rows[0].points))assert.equal(state.paint.filter(p=>p.text===text&&['#000000','#ffffff'].includes(p.ink)).length,1,'single position price '+text);
  await patch({position:{priceLabels:false}});assert.equal((await read()).positions,0);await clear();
 }
 // Labels packed close to the live candle, including a native indicator label.
 await w.stream(1);await page.waitForTimeout(450);
 await body.evaluate(()=>window.fixtureChart.pine.apply({id:'axis-study',source:'//@version=6\nindicator("Axis",overlay=true)\nplot(close+0.17,color=#ab0099)'}));
 await body.evaluate(()=>{
  const d=window.fixtureDraw,c=window.fixtureChart,r=c.displayedRows().at(-1);
  for(const offset of [-.11,-.08,-.05,-.02,.02,.05,.08,.11]){
   d.select('horizontal');d.add({time:r.time,price:r.close+offset});
  }
 });
 // The countdown moves on every second: compare a picture with the text of the same second.
 for(let i=0;i<6;i++){state=await read();if(state.paint.some(p=>p.text===state.clock?.text))break;await page.waitForTimeout(130);}
 assert.equal(state.labels.length,8);assert.ok(state.clock);
 const painted=state.paint.filter(p=>['#000000','#ffffff'].includes(p.ink)).sort((a,b)=>a.y-b.y);
 assert.ok(painted.some(v=>v.text===(state.last+.17).toFixed(2)),JSON.stringify(painted));
 assert.ok(painted.some(v=>v.text===state.last.toFixed(2))&&painted.some(v=>v.text===state.clock.text),'price and countdown are painted');
 for(const label of state.labels)assert.ok(painted.some(v=>v.text===label.text),'missing '+label.text);
 for(let i=1;i<painted.length;i++)assert.ok(painted[i].y-painted[i-1].y>=14,JSON.stringify(painted));
 await clear();await body.evaluate(()=>window.fixtureChart.pine.remove('axis-study'));
 // Light mode, high contrast colours and a non-decimal multiple of the minimum display unit.
 await body.evaluate(()=>{
  const c=window.fixtureChart,d=window.fixtureDraw,t=c.displayedRows().at(-1).time;
  c.theme(false);c.setContract({symbol:'XAUUSD',tick:.25,digits:2});
  d.select('horizontal');d.add({time:t,price:3677.38});d.recolor(d.rows()[0].id,'#ffdd44');
 });
 state=await read();assertLabels(state,['3677.50']);assert.equal(state.labels[0].ink,'#000000');
 assert.deepEqual(w.errors,[]);await w.context.close();
 console.log('PASS native drawing price labels, previews, edits, settings, defaults, reload, timeframe, collisions and countdown');
}finally{await browser.close();}
