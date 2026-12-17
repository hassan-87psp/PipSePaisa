// Before/after evidence for the 15 owner acceptance categories.
// Real application source for both states; authentication, storage, quotes and candles are identical controlled fixtures.
import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {openWorkspace} from './workspace-evidence-fixture.mjs';
// This test switches between provider symbols; the released chart offers Gold only.
process.env.PSP_CHART_SYMBOLS='*';
const {chromium}=await import(process.env.FIXTURE_PLAYWRIGHT||'playwright');
const browser=await chromium.launch({headless:true,...(process.env.FIXTURE_CHROMIUM?{executablePath:process.env.FIXTURE_CHROMIUM}:{})});
const out=path.resolve(process.env.EVIDENCE_DIR||'premium-editor-evidence/before-after');await mkdir(out,{recursive:true});
const states={before:[process.env.BASELINE_FRONTEND_ROOT||'baseline-frontend',process.env.BASELINE_BACKEND_ROOT||'baseline-backend'],after:['.',process.env.BACKEND_ROOT||'backend-candidate']};
const prefs={watchlists:[{id:'gold',name:'Gold watch',symbols:['XAUUSD','XAGUSD','EURUSD','GBPUSD','BTCUSD']}],activeWatchlist:'gold',favoriteTools:['trendline','horizontal','rectangle','fibonacci','long-position'],favoriteToolbarVisible:true};
const manifest=[];let failed=0;
for(const [state,[frontendRoot,backend]] of Object.entries(states)){
 const {renderWorkspace}=await import(pathToFileURL(path.resolve(backend,backend===(process.env.BASELINE_BACKEND_ROOT||'baseline-backend')?'api/private-chart.js':'api/private-chart.mjs')));
 const open=async(width,height,theme,extra={},touch=false)=>{const x=await openWorkspace(browser,{frontendRoot,renderWorkspace,viewport:{width,height},theme,prefs:{...prefs,...extra},contextOptions:touch?{hasTouch:true,isMobile:true,deviceScaleFactor:2}:{}});await x.ready(1);await x.stream(1);await x.page.waitForTimeout(400);return x;};
 const save=async(x,name,target=x.page,options={})=>{const file=name+'-'+state+'.png';await target.screenshot({path:path.join(out,file),...options});manifest.push({category:Number(name.slice(0,2)),state,file});};
 const category=async(name,fn)=>{try{await fn();console.log('CAPTURED',name,state);}catch(e){failed++;console.error('FAIL',name,state,e.message.split('\n')[0]);}};
 const draw=async x=>{const f=x.pane(1),b=await f.locator('#chart').boundingBox();await f.locator('.drawing-rail [data-drawing="rectangle"]').click();for(const [dx,dy] of [[.35,.32],[.6,.5]])await x.page.mouse.click(b.x+b.width*dx,b.y+b.height*dy);await f.locator('#drawing-floating').waitFor();await x.page.waitForTimeout(250);};
 for(const [n,theme] of [['01-desktop-light','light'],['02-desktop-dark','dark']])await category(n,async()=>{const x=await open(1920,1080,theme);try{await save(x,n);assert.deepEqual(x.errors,[]);}finally{await x.context.close();}});
 const x=await open(1440,900,'light'),f=x.pane(1);
 await category('03-top-toolbar',()=>save(x,'03-top-toolbar',f.locator('.toolbar')));
 await category('04-left-drawing-toolbar',()=>save(x,'04-left-drawing-toolbar',f.locator('.drawing-rail')));
 await category('05-right-toolbar-and-sidebar',async()=>{await f.locator('#details-open').click();await x.page.waitForTimeout(250);const b=await f.locator('#side-panel').boundingBox();await save(x,'05-right-toolbar-and-sidebar',x.page,{clip:{x:b.x,y:b.y,width:1440-b.x,height:b.height}});await f.locator('#side-close').click();});
 await category('06-drawing-category-menus',async()=>{for(const group of ['lines','fibs','patterns','shapes','measure','brushes','annotations']){await f.locator('[data-tool-group="'+group+'"]').click();const menu=f.locator('#group-'+group);await menu.waitFor();const r=await menu.evaluate(e=>{const b=e.getBoundingClientRect();return b.left>=0&&b.top>=0&&b.right<=innerWidth&&b.bottom<=innerHeight;});assert.equal(r,true,group+' menu outside workspace');await save(x,'06-drawing-category-menus-'+group);await x.page.keyboard.press('Escape');}});
 await category('07-floating-favorites-toolbar',()=>save(x,'07-floating-favorites-toolbar'));
 await category('08-selected-drawing-toolbar',async()=>{await draw(x);await save(x,'08-selected-drawing-toolbar');await f.locator('#floating-delete').click();});
 await category('09-chart-settings-dialog',async()=>{await f.locator('#settings-open').click();await x.page.waitForTimeout(250);await save(x,'09-chart-settings-dialog');await x.page.keyboard.press('Escape');});
 await category('10-indicators-dialog',async()=>{await f.locator('#indicators-open').click();if(await f.locator('#indicator-add').count())await f.locator('#indicator-add').click();/* the former version */else{await f.locator('[data-study="SMA"]').click();await f.locator('[data-study-section="chart"]').click();}await f.locator('.indicator-row').waitFor();await save(x,'10-indicators-dialog');await f.locator('.indicator-row').getByText('Remove',{exact:true}).click();await x.page.keyboard.press('Escape');});
 await category('11-watchlist-and-object-tree',async()=>{await f.locator('#watch-open').click();await x.page.waitForTimeout(600);await save(x,'11-watchlist-and-object-tree-watchlist');await draw(x);await f.locator('#tree-open').click();await x.page.waitForTimeout(400);await save(x,'11-watchlist-and-object-tree-objects');});
 assert.deepEqual(x.errors,[]);await x.context.close();
 for(const [n,count] of [['12-dual-chart-layout',2],['13-four-chart-layout',4]])await category(n,async()=>{const y=await open(1920,1080,'dark',{favoriteTools:[]});try{await y.page.locator('#workspace-grid').selectOption(String(count));for(let i=2;i<=count;i++){await y.ready(i);await y.stream(i);}for(const [i,res] of [[2,'60'],[3,'15'],[4,'D']])if(i<=count){const q=y.pane(i),button=q.locator('button[data-resolution="'+res+'"]');if(await button.isVisible())await button.click();else await q.locator('#resolution').selectOption(res);await q.locator('#displayed-timeframe[data-displayed-resolution="'+res+'"]').waitFor({timeout:20000});}await y.page.waitForTimeout(700);await save(y,n);assert.deepEqual(y.errors,[]);}finally{await y.context.close();}});
 await category('14-mobile-portrait',async()=>{const y=await open(390,844,'dark',{favoriteTools:[]},true);try{await save(y,'14-mobile-portrait');}finally{await y.context.close();}});
 await category('15-mobile-landscape',async()=>{const y=await open(844,390,'dark',{favoriteTools:[]},true);try{await save(y,'15-mobile-landscape');}finally{await y.context.close();}});
}
await browser.close();
const covered=new Set(manifest.map(m=>m.category+m.state));await writeFile(path.join(out,'manifest.json'),JSON.stringify({evidence:'controlled browser fixture; identical candle walk for both states',categories:15,files:manifest},null,1));
for(let i=1;i<=15;i++)for(const s of ['before','after'])if(!covered.has(i+s)){failed++;console.error('MISSING',i,s);}
if(failed)process.exit(1);console.log('VISUAL_EVIDENCE',JSON.stringify({categories:15,files:manifest.length}));
