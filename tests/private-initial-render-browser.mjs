// Opening the private chart: time until candles are really visible, request order and blank-chart recovery.
// The access handler is the real one. Network distance is simulated with the fixed delays below, so the numbers compare
// the two versions under equal conditions; they are not production timings.
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {openWorkspace} from './workspace-evidence-fixture.mjs';
const {chromium}=await import(process.env.FIXTURE_PLAYWRIGHT||'playwright'),require=createRequire(import.meta.url);
const CANDIDATE=process.env.BACKEND_ROOT||'backend-candidate',BEFORE=[process.env.INITIAL_BEFORE_FRONTEND||'initial-before-frontend',process.env.INITIAL_BEFORE_BACKEND||'initial-before-backend'];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// Owner in Malaysia, database in Tokyo. The function ran in Washington before and runs in Tokyo after the change.
const ASSET=60,PROVIDER=120,WASHINGTON={client:230,database:165},TOKYO={client:75,database:5};
const browser=await chromium.launch({headless:true,...(process.env.FIXTURE_CHROMIUM?{executablePath:process.env.FIXTURE_CHROMIUM}:{})});
async function sample([frontendRoot,backend],region,prefs={},viewport={width:1440,height:900}){
 const file=path.resolve(backend,'api/private-chart.mjs'),{renderWorkspace}=await import(pathToFileURL(file)),access=require(path.resolve(backend,'lib/private-chart-access.cjs'));
 const database=async url=>{await sleep(region.database);const u=String(url);return new Response(JSON.stringify(u.endsWith('/auth/v1/user')?{id:'owner',is_anonymous:false,email_confirmed_at:'2026-01-01'}:true),{status:200});};
 const central=access.createCentralRpc(database);
 const w=await openWorkspace(browser,{frontendRoot,renderWorkspace,viewport,prefs}),page=w.page;
 const requests=[];page.on('request',r=>requests.push(r.url()));
 // Outermost routes: add distance, then fall through to the shared fixture.
 await page.route('https://www.pipsepaisa.com/**',async r=>{await sleep(ASSET);await r.fallback();});
 await page.route('https://biquote.io/**',async r=>{await sleep(PROVIDER);await r.fallback();});
 let nested=null;
 await page.route('https://pipsepaisa-api.vercel.app/api/private-chart',async r=>{
  const q=r.request();await sleep(region.client);if(q.method()==='OPTIONS')return r.fallback();
  const handler=access.createHandler({authorize:h=>access.verifyOwner(h,database),workspace:()=>'ready',centralAvailable:central.centralAvailable,centralHistory:async()=>({status:503,body:{}})});
  const headers={},res={status(c){this.code=c;return this;},json(v){this.body=v;return this;},end(){return this;},setHeader(k,v){headers[k.toLowerCase()]=v;}};
  await handler({method:'POST',headers:{origin:'https://www.pipsepaisa.com',authorization:q.headers().authorization},body:q.postDataJSON()},res);
  assert.equal(res.code,200);nested=headers['server-timing']??nested;await r.fallback();});
 // Both moments are taken inside the pages, so test polling does not distort them.
 await page.addInitScript(()=>{if(location.href==='about:srcdoc')return;new MutationObserver((_,o)=>{if(document.querySelector('#private-chart-host iframe')){window.grantedAt=Date.now();o.disconnect();}}).observe(document,{childList:true,subtree:true});});
 const start=Date.now();await page.reload({waitUntil:'commit'});await page.waitForFunction(()=>window.grantedAt,null,{timeout:30000});const granted=await page.evaluate(()=>window.grantedAt)-start;
 const state=await w.body(1).evaluate(async()=>{const end=Date.now()+8000;while(Date.now()<end){const c=window.fixtureChart,r=c?.displayedRows?.().at(-1),p=r&&c.project({time:r.time,price:r.close}),b=r&&c.paneBounds();if(p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=b.width&&p.y>=0&&p.y<=b.height)return {visible:true,auto:c.scaleAuto(),at:Date.now()};await new Promise(r=>requestAnimationFrame(r));}return {visible:false,auto:window.fixtureChart?.scaleAuto?.()};});
 const out={accessMs:granted,candlesMs:state.at-start,visible:state.visible,auto:state.auto,workspaceRequests:w.stats.workspace-1,history:requests.filter(u=>/ohlc/.test(u)).length,duplicateModules:requests.filter(u=>/\.mjs/.test(u)).map(u=>u.split('?')[0]).filter((u,i,a)=>a.indexOf(u)!==i).length,serverTiming:nested};
 // The candles must also fill a sensible part of the pane, not collapse to a line.
 if(state.visible){await sleep(400);out.filled=await w.body(1).evaluate(()=>{const c=window.fixtureChart,b=c.paneBounds(),y=c.displayedRows().slice(-300).flatMap(r=>[r.high,r.low].map(price=>c.project({time:r.time,price}))).filter(p=>p&&p.x>=0&&p.x<=b.width&&Number.isFinite(p.y)).map(p=>p.y);return Number(((Math.max(...y)-Math.min(...y))/b.height).toFixed(2));});}
 const errors=[...w.errors];await w.context.close();assert.deepEqual(errors,[]);return out;
}
const median=a=>[...a].sort((x,y)=>x-y)[Math.floor(a.length/2)];
async function series(roots,region){const all=[];for(let i=0;i<3;i++)all.push(await sample(roots,region));return {accessMs:median(all.map(x=>x.accessMs)),candlesMs:median(all.map(x=>x.candlesMs)),duplicateModules:all[0].duplicateModules,serverTiming:all[0].serverTiming};}
const locked={chartView:{up:'#089981',down:'#f23645',grid:true,verticalGrid:true,mode:0,auto:false,margin:8,wick:true,border:true,priceLine:true,bidAsk:false,previousClose:false,countdown:true,ohlc:true,crosshair:0,timezone:'UTC'}};
try{
 const now=['.',CANDIDATE],after=await series(now,TOKYO),codeOnly=await series(now,WASHINGTON);
 const before=existsSync(BEFORE[0])?{...await series(BEFORE,WASHINGTON),lockedScale:await sample(BEFORE,WASHINGTON,locked)}:null;
 console.log('INITIAL_RENDER_MEASUREMENT',JSON.stringify({before,codeOnly,after},null,1));
 if(before){assert.ok(codeOnly.candlesMs<before.candlesMs,'the code change alone is faster');assert.ok(after.accessMs<before.accessMs,'access is granted sooner');}
 assert.equal(after.duplicateModules,0);
 // A saved manual price scale, log and percentage modes, and a small or short pane must all open with candles on screen.
 for(const [name,prefs,viewport] of [['locked scale',locked],['locked log scale',{chartView:{...locked.chartView,mode:1}}],['locked percentage scale',{chartView:{...locked.chartView,mode:2}}],['phone',locked,{width:390,height:844}],['short window',locked,{width:1100,height:420}]]){
  const x=await sample(now,TOKYO,prefs,viewport);console.log(name,JSON.stringify(x));
  assert.ok(x.visible&&x.auto,name+' opens with visible candles');assert.ok(x.filled>.3&&x.filled<=1,name+' uses the pane height');assert.equal(x.workspaceRequests,1);assert.equal(x.history,1,name+' loads its history once');}
 console.log('PASS initial chart opens with visible candles and no duplicate start-up requests');
}finally{await browser.close();}
