// Integrated shell + protected renderer across the mandatory responsive matrix. Controlled fixture data.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {openWorkspace} from './workspace-evidence-fixture.mjs';
const {chromium}=await import(process.env.FIXTURE_PLAYWRIGHT||'playwright');
const {renderWorkspace}=await import(pathToFileURL(path.join(path.resolve(process.env.BACKEND_ROOT||'backend-candidate'),'api/private-chart.mjs')));
const browser=await chromium.launch({headless:true,...(process.env.FIXTURE_CHROMIUM?{executablePath:process.env.FIXTURE_CHROMIUM}:{})});
const out=path.resolve(process.env.EVIDENCE_DIR||'premium-editor-evidence')+'/responsive';await mkdir(out,{recursive:true});
const sizes=[[1920,1080],[1440,900],[1366,768],[1024,768],[768,1024,true],[430,932,true],[390,844,true],[360,800,true],[844,390,true],[932,430,true]];let passed=0;const failures=[];
for(const [width,height,touch=false] of sizes)for(const theme of ['light','dark']){
 const name=width+'x'+height+'-'+theme,x=await openWorkspace(browser,{renderWorkspace,viewport:{width,height},theme,contextOptions:touch?{hasTouch:true,isMobile:true}:{}});
 try{
  await x.ready(1);await x.stream(1);const f=x.pane(1),body=x.body(1),tap=l=>touch?l.tap():l.click();await x.page.waitForTimeout(250);
  const shell=await x.page.evaluate(()=>{const bar=document.getElementById('editor-bar'),r=e=>e.getBoundingClientRect(),items=[...bar.querySelectorAll('button,a,select,label')].filter(e=>r(e).width>0);return {w:innerWidth,scroll:document.documentElement.scrollWidth,theme:document.body.dataset.theme,overlap:items.some((e,i)=>i&&r(items[i-1]).right>r(e).left+1),overflow:bar.scrollWidth-bar.clientWidth};});
  assert.ok(shell.scroll<=shell.w+1,'shell horizontal overflow');assert.equal(shell.theme,theme);assert.equal(shell.overlap,false,'bottom controls overlap');assert.ok(shell.overflow<=1,'bottom bar clipped by '+shell.overflow);
  const d=await body.evaluate(b=>{const q=s=>b.querySelector(s),r=s=>q(s).getBoundingClientRect(),t=window.fixtureNative.timeScale(),v=t.getVisibleLogicalRange(),top=[...b.querySelectorAll('.toolbar button,.toolbar select')].filter(e=>e.getBoundingClientRect().width>0),rail=[...b.querySelectorAll('.drawing-rail button')].filter(e=>e.getBoundingClientRect().width>0);
   return {w:innerWidth,scroll:b.scrollWidth,theme:b.dataset.theme,chart:{w:r('#chart').width,h:r('#chart').height},spacing:t.width()/(v.to-v.from),outside:top.filter(e=>e.getBoundingClientRect().right>innerWidth+1||e.getBoundingClientRect().left<-1).map(e=>e.id),small:matchMedia('(pointer:coarse)').matches&&innerHeight>480?top.filter(e=>e.getBoundingClientRect().height<40).map(e=>e.id):[],tools:rail.length,legendOverAxis:r('.chart-info').right>r('#chart').left+t.width()+2,railReach:rail.every(e=>{e.scrollIntoView({block:'nearest'});const a=e.getBoundingClientRect(),p=r('.drawing-rail');return a.top>=p.top-1&&a.bottom<=p.bottom+1;})};});
  assert.ok(d.scroll<=d.w+1,'chart horizontal overflow');assert.equal(d.theme,theme);assert.ok(d.chart.w>=width*.6&&d.chart.h>=height*.45,'chart size '+JSON.stringify(d.chart));assert.ok(d.spacing>=5.5&&d.spacing<=9,'candle spacing '+d.spacing);assert.deepEqual(d.outside,[],'clipped toolbar controls');assert.deepEqual(d.small,[],'touch targets');assert.ok(d.tools>=18&&d.railReach,'drawing tools unreachable');assert.equal(d.legendOverAxis,false,'legend covers price axis');
  const inside=async s=>{const l=f.locator(s);await l.waitFor();const r=await l.evaluate(e=>{const b=e.getBoundingClientRect();return {ok:b.width>0&&b.left>=-1&&b.top>=-1&&b.right<=innerWidth+1&&b.bottom<=innerHeight+1,x:e.scrollWidth-e.clientWidth};});assert.ok(r.ok,s+' outside viewport');assert.ok(r.x<=1,s+' scrolls horizontally');};
  for(const [open,dialog] of [['#symbol-open','#symbol-dialog'],['#interval-open','#interval-dialog'],['#chart-type-open','#chart-type-dialog'],['#indicators-open','#indicator-dialog'],['#more-open','#more-dialog']]){await tap(f.locator(open));await inside(dialog);await tap(f.locator(dialog+' .dialog-close').first());await f.locator(dialog).waitFor({state:'hidden'});}
  await tap(f.locator('#more-open'));await tap(f.locator('#settings-more'));await inside('#settings-dialog');await tap(f.locator('#settings-dialog .dialog-close').first());
  for(const panel of ['#watch-open','#tree-open','#alerts-open']){await tap(f.locator(panel));await inside('#side-panel');await tap(f.locator('#side-close'));}
  await tap(f.locator('[data-tool-group="fibs"]'));await inside('#group-fibs');await x.page.keyboard.press('Escape');
  const box=await f.locator('#chart').boundingBox();await tap(f.locator('.drawing-rail [data-drawing="rectangle"]'));for(const [dx,dy] of [[.3,.45],[.55,.65]])await (touch?x.page.touchscreen.tap(box.x+box.width*dx,box.y+box.height*dy):x.page.mouse.click(box.x+box.width*dx,box.y+box.height*dy));
  await body.evaluate(()=>new Promise((ok,no)=>{const end=Date.now()+5000,t=setInterval(()=>{if(window.fixtureDraw.rows().length===1){clearInterval(t);ok();}else if(Date.now()>end){clearInterval(t);no(Error('drawing not created by '+matchMedia('(pointer:coarse)').matches));}},40);}));await inside('#drawing-floating').catch(e=>{if(!/scrolls/.test(e.message))throw e;});
  await tap(x.page.locator('#pine-toggle'));const pine=await x.page.locator('#private-editor').boundingBox();assert.ok(pine&&pine.width<=width&&pine.y+pine.height<=height+1,'Pine Editor outside viewport');assert.ok((await f.locator('#chart').boundingBox()).height>0);await tap(x.page.locator('#pine-toggle'));
  await x.page.screenshot({path:out+'/'+name+'.png'});assert.deepEqual(x.errors,[]);passed++;console.log('PASS',name,JSON.stringify({chart:d.chart,spacing:+d.spacing.toFixed(2)}));
 }catch(e){failures.push(name);console.error('FAIL',name,e.message.split('\n')[0]);await x.page.screenshot({path:out+'/'+name+'-failure.png'}).catch(()=>{});}finally{await x.context.close();}
}
await browser.close();console.log('RESPONSIVE_MATRIX',JSON.stringify({passed,total:sizes.length*2,failures}));if(failures.length)process.exit(1);
