// Every drawing tool through the real toolbar and pointer: preview, exact anchors, handles, moving, delete and undo.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {openWorkspace} from './workspace-evidence-fixture.mjs';
const {chromium}=await import(process.env.FIXTURE_PLAYWRIGHT||'playwright'),backend=process.env.BACKEND_ROOT||'backend-candidate',shots=process.env.DRAWING_SHOTS||'';
const {renderWorkspace}=await import(pathToFileURL(path.resolve(backend,'api/private-chart.mjs')));if(shots)await mkdir(shots,{recursive:true});
const browser=await chromium.launch({headless:true,...(process.env.FIXTURE_CHROMIUM?{executablePath:process.env.FIXTURE_CHROMIUM}:{})});
const html=renderWorkspace('https://www.pipsepaisa.com','fixture-1234567890123456'),arities=JSON.parse(html.match(/const drawingArities=Object\.freeze\((\{.*?\})\)/)[1]);
const failures=[],POSITIONS=['long-position','short-position'],LOCKED_SIZE=['gann-fixed-square'],WRITTEN=['text','price-label','note','anchored-text','callout','flag','pin'];
// Zigzag anchors, chosen so that every tool has a sensible shape.
const layout=n=>Array.from({length:n},(_,i)=>n===2?[[330,420],[560,290]][i]:n===3?[[300,430],[520,300],[640,390]][i]:[250+i*80,i%2?290+(i%3)*14:420-(i%4)*12]);
try{
 const w=await openWorkspace(browser,{frontendRoot:'.',renderWorkspace,viewport:{width:1280,height:800},theme:'dark'});await w.ready(1);await w.hourly(1);await w.body(1).evaluate(()=>window.fixtureNative.timeScale().applyOptions({shiftVisibleRangeOnNewBar:false}));
 const f=w.pane(1),page=w.page,body=w.body(1),box=await f.locator('#chart').boundingBox(),X=x=>box.x+x,Y=y=>box.y+y;
 const rows=()=>body.evaluate(()=>window.fixtureDraw.rows()),px=()=>body.evaluate(()=>window.fixtureDraw.rows().at(-1)?.points.map(p=>window.fixtureChart.project(p))),ink=()=>body.evaluate(async()=>{await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));const c=document.querySelector('#chart>canvas'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i]>20)n++;return n;});
 const choose=kind=>body.evaluate((_,kind)=>document.querySelector('[data-drawing="'+kind+'"]').click(),kind);
 const near=(a,b,t=1.6)=>Math.abs(a.x-b.x)<=t&&Math.abs(a.y-b.y)<=t;
 const drag=async(from,to)=>{await page.mouse.move(X(from.x),Y(from.y));await page.mouse.down();await page.mouse.move(X((from.x+to.x)/2),Y((from.y+to.y)/2),{steps:3});await page.mouse.move(X(to.x),Y(to.y),{steps:3});await page.mouse.up();};
 for(const [kind,arity] of Object.entries(arities)){try{
  const fail=m=>failures.push(kind+': '+m);await choose(kind);const free=arity===0,stroke=['brush','highlighter'].includes(kind),position=POSITIONS.includes(kind),at=layout(position||kind==='anchored-text'?1:free?4:arity);
  if(stroke){await page.mouse.move(X(300),Y(400));await page.mouse.down();for(let i=1;i<=20;i++)await page.mouse.move(X(300+i*12),Y(400-Math.sin(i/3)*60));if(await ink()<200)fail('no preview while drawing');await page.mouse.up();}
  else{for(let i=0;i<at.length;i++){await page.mouse.move(X(at[i][0]),Y(at[i][1]),{steps:2});if(i===at.length-1&&(i>0||position)&&kind!=='anchored-text'&&await ink()<60)fail('no preview');await page.mouse.click(X(at[i][0]),Y(at[i][1]));}if(free)await page.keyboard.press('Enter');}
  if(WRITTEN.includes(kind)){if(!await body.evaluate(()=>document.activeElement?.className==='chart-text-entry'))fail('does not ask for its text');await page.keyboard.type('Gold');await page.keyboard.press('Enter');if((await rows()).at(-1)?.style?.text!=='Gold')fail('text was not kept');}
  let all=await rows();if(all.length!==1){fail('created '+all.length);await page.keyboard.press('Escape');await body.evaluate(()=>{for(const r of window.fixtureDraw.rows())window.fixtureDraw.erase(r.id);});continue;}
  if(await ink()<60)fail('nothing painted');
  if(shots){await page.mouse.move(X(30),Y(600));await page.screenshot({path:path.join(shots,kind+'.png'),clip:{x:X(180),y:Y(90),width:640,height:430}});}
  // Anchored text belongs to a place on the screen: one click, and moving it changes that place only.
  if(kind==='anchored-text'){const place=async()=>(await rows())[0].style.screenAnchor,size=await body.evaluate(()=>window.fixtureChart.paneBounds()),a=await place();if(Math.abs(a[0]*size.width-at[0][0])>1.6||Math.abs(a[1]*size.height-at[0][1])>1.6)fail('placed at '+a);const points=JSON.stringify((await rows())[0].points);const g=await body.evaluate(()=>{const c=window.fixtureChart,b=c.paneBounds(),r=window.PSPChartCore.annotationGeometry(window.fixtureDraw.rows()[0],c.project,b.width,b.height,c.formatPresentationPrice);return {x:r.x+r.w/2,y:r.y+r.h/2};});await drag(g,{x:g.x+60,y:g.y-40});const b=await place();if(Math.abs((b[0]-a[0])*size.width-60)>3||Math.abs((b[1]-a[1])*size.height+40)>3)fail('moved to '+b);if(JSON.stringify((await rows())[0].points)!==points)fail('its chart points changed');await page.keyboard.press('Control+z');if(JSON.stringify(await place())!==JSON.stringify(a))fail('undo did not restore');await body.evaluate(()=>{const s=document.getElementById('draw-select');s.value=window.fixtureDraw.rows()[0].id;s.dispatchEvent(new Event('change'));});await page.keyboard.press('Delete');if((await rows()).length)fail('Delete key left it');continue;}
  let p=await px();if(!stroke&&!position&&!LOCKED_SIZE.includes(kind))at.forEach(([x,y],i)=>{if(!near(p[i],{x,y}))fail('anchor '+i+' at '+JSON.stringify(p[i])+' not '+[x,y]);});
  // One handle: exactly that anchor follows the pointer.
  if(!stroke&&!position&&!LOCKED_SIZE.includes(kind)){const i=at.length>1?1:0,to={x:p[i].x+34,y:p[i].y-23};await drag(p[i],to);const q=await px();if(!near(q[i],to))fail('handle went to '+JSON.stringify(q[i])+' not '+JSON.stringify(to));q.forEach((v,j)=>{if(j!==i&&!near(v,p[j],.6))fail('anchor '+j+' moved with the handle');});p=q;}
  const last=JSON.stringify((await rows())[0].points);
  // Away from the handles the whole drawing moves and keeps its shape.
  const spots=position?[{x:at[0][0]+30,y:at[0][1]-40}]:await body.evaluate((_,loose)=>{const c=document.querySelector('#chart>canvas'),pts=window.fixtureDraw.rows()[0].points.map(p=>window.fixtureChart.project(p)),ratio=devicePixelRatio,ctx=c.getContext('2d'),w=c.width,h=c.height,d=ctx.getImageData(0,0,w,h).data,xs=pts.map(p=>p.x),ys=pts.map(p=>p.y);const mids=pts.length===2?[{x:xs[0],y:ys[1]},{x:xs[1],y:ys[0]},{x:(xs[0]+xs[1])/2,y:ys[0]},{x:(xs[0]+xs[1])/2,y:ys[1]},{x:xs[0],y:(ys[0]+ys[1])/2},{x:xs[1],y:(ys[0]+ys[1])/2}]:[],clear=(x,y)=>loose||[...pts,...mids].every(p=>Math.hypot(p.x-x,p.y-y)>16),out=[];for(const pad of [4,40,400])for(let y=Math.max(60,Math.min(...ys)-pad);y<Math.min(h/ratio-40,Math.max(...ys)+pad);y+=7)for(let x=Math.max(60,Math.min(...xs)-pad);x<Math.min(w/ratio-60,Math.max(...xs)+pad);x+=1)if(clear(x,y)&&d[(Math.round(y*ratio)*w+Math.round(x*ratio))*4+3]>60&&!out.some(o=>Math.hypot(o.x-x,o.y-y)<12)){out.push({x,y});if(out.length>14)return out;}return out;},stroke);
  let spot=null;for(const v of spots){await page.mouse.move(X(v.x),Y(v.y));if(await body.evaluate(()=>document.getElementById('chart').style.cursor)==='move'){spot=v;break;}}
  if(spot){const before=await px();await drag(spot,{x:spot.x-41,y:spot.y+27});const after=await px(),moved=JSON.stringify((await rows())[0].points)!==last;if(!moved)fail('cannot be moved by its body at '+JSON.stringify(spot));else{const dx=after[0].x-before[0].x,dy=after[0].y-before[0].y;if(Math.abs(dx+41)>8.5||Math.abs(dy-27)>3)fail('moved by '+[dx,dy].map(v=>v.toFixed(1)));after.forEach((v,i)=>{if(Math.abs(v.x-before[i].x-dx)>1.6||Math.abs(v.y-before[i].y-dy)>1.6)fail('shape changed while moving');});await page.keyboard.press('Control+z');if(JSON.stringify((await rows())[0]?.points)!==last)fail('undo did not restore');}}
  else if(at.length>1)fail('no visible body');
  await body.evaluate(()=>{const s=document.getElementById('draw-select');s.value=window.fixtureDraw.rows()[0]?.id||'';s.dispatchEvent(new Event('change'));});await page.keyboard.press('Delete');all=await rows();if(all.length)fail('Delete key left it');
  await body.evaluate(()=>{for(const r of window.fixtureDraw.rows())window.fixtureDraw.erase(r.id);});
 }catch(e){failures.push(kind+': '+e.message.slice(0,160));await page.keyboard.press('Escape');await body.evaluate(()=>{for(const r of window.fixtureDraw.rows())window.fixtureDraw.erase(r.id);});}}
 assert.deepEqual(w.errors,[]);assert.deepEqual(failures,[]);assert.equal(Object.keys(arities).length,71);await w.context.close();
 console.log('PASS all 71 drawing tools: preview, exact anchors, handles, moving, undo and delete');
}finally{await browser.close();}
