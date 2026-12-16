import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
import {renderWorkspace} from '../backend-candidate/api/private-chart.js';
// Actual frontend shell, opaque chart renderer and drawing port from pinned candidates.
// Authentication, storage and provider inputs are isolated fixtures. No production writes.
const origin='https://www.pipsepaisa.com',api='https://pipsepaisa-api.vercel.app/api/private-chart';
const browser=await chromium.launch({headless:true});
const page=await browser.newPage({viewport:{width:1920,height:1080}});const errors=[];
page.on('pageerror',e=>errors.push(e.message));
const diagnostics=[];
const safeUrl=value=>{try{const u=new URL(value);return u.protocol==='https:'||u.protocol==='http:'?u.origin+u.pathname:u.protocol;}catch{return 'unknown';}};
const record=(kind,details)=>{if(diagnostics.length<150)diagnostics.push({kind,...details});};
page.on('pageerror',e=>record('pageerror',{message:e.message.slice(0,300)}));
page.on('requestfailed',r=>record('requestfailed',{url:safeUrl(r.url()),reason:r.failure()?.errorText}));
page.on('response',r=>{if(r.url().includes('biquote.io')||r.url().includes('/api/private-chart')||r.status()>=400)record('response',{url:safeUrl(r.url()),status:r.status()});});
page.on('framenavigated',f=>record('frame',{url:safeUrl(f.url())}));

let authorized=true;
const authScript=String.raw`window.supabase={createClient(){
const load=()=>JSON.parse(sessionStorage.getItem('fixture-drawings')||'{}');
return {auth:{getSession:async()=>({data:{session:{access_token:'fixture.owner.token',user:{id:'owner'}}}}),getUser:async()=>({data:{user:{id:'owner'}}}),onAuthStateChange(fn){window.fixtureAuth=fn;return {data:{subscription:{unsubscribe(){}}}}}},
rpc:async()=>({error:true}),from(table){if(table!=='psp_private_chart_drawings')throw Error('Unexpected fixture table');const q={};return {select(){return this},eq(k,v){q[k]=v;return this},async maybeSingle(){const d=load()[q.user_id+':'+q.symbol+':'+q.resolution];return {data:d?{drawings:d}:null}},async upsert(row){await new Promise(r=>setTimeout(r,80));const d=load();d[row.user_id+':'+row.symbol+':'+row.resolution]=row.drawings;sessionStorage.setItem('fixture-drawings',JSON.stringify(d));return {error:null};}}}};}};`;
const signalFixture=String.raw`window.fixtureHubs=[];class Hub{constructor(){this.handlers={};this.calls=[];this.running=false;window.fixtureHubs.push(this)}on(k,fn){this.handlers[k]=fn}onclose(fn){this.closed=fn}onreconnecting(fn){this.reconnecting=fn}onreconnected(fn){this.reconnected=fn}async start(){this.running=true}async stop(){this.running=false;this.closed?.()}async invoke(name,...args){this.calls.push([name,...args]);}emit(k,v){if(this.running)this.handlers[k]?.(v)}}window.signalR={HubConnectionBuilder:class{withUrl(){return this}withAutomaticReconnect(){return this}build(){return new Hub()}}};`;
const names=[{name:'XAUUSD',type:'Metals',description:'Gold / US Dollar',isActive:true,digits:2},{name:'EURUSD',type:'Forex',description:'Euro / US Dollar',isActive:true,digits:5}];
const meta=n=>names.find(x=>x.name===n);const width={'1m':60000,'5m':300000,'15m':900000,'30m':1800000,'1h':3600000,'4h':14400000,'1d':86400000};
const base=n=>n==='XAUUSD'?3700:1.2;
const tick=(n,at=Date.now())=>({symbol:n,bid:base(n),ask:base(n)+(n==='XAUUSD'?.2:.0002),timestamp:new Date(at).toISOString(),marketState:'open',stale:false});
const cors={'access-control-allow-origin':'*','content-type':'application/json'};
try{
 await page.route(origin+'/**',async route=>{const p=new URL(route.request().url()).pathname;
 if(p==='/advancedcharts/')return route.fulfill({contentType:'text/html',body:(await readFile('advancedcharts/index.html','utf8')).replace(/<script defer src="https:\/\/cdn\.jsdelivr\.net[^"]+"><\/script>/,'<script src="/fixture-auth.js"></script>')});
 if(p==='/fixture-auth.js')return route.fulfill({contentType:'application/javascript',body:authScript});
 if(p.startsWith('/advancedcharts/'))return route.fulfill({contentType:p.endsWith('.css')?'text/css':'application/javascript',body:await readFile('.'+p,'utf8')});return route.abort();});
 await page.route('https://cdn.jsdelivr.net/npm/@microsoft/signalr@8.0.7/dist/browser/signalr.min.js',r=>r.fulfill({contentType:'application/javascript',body:signalFixture}));
 await page.route('https://biquote.io/**',async r=>{const u=new URL(r.request().url()),parts=u.pathname.split('/').filter(Boolean);let data;
 if(parts[1]==='symbols'||parts[1]==='active')data=parts[2]?meta(parts[2]):names;
 else if(parts[2]==='ohlc'){const n=parts[1],interval=u.searchParams.get('interval'),w=width[interval];if(!w)return r.fulfill({status:400,headers:cors,json:{error:'fixture interval'}});const t=Math.floor(Date.now()/w)*w;const step=n==='XAUUSD'?0.25:0.00005;data={symbol:n,interval,bars:u.searchParams.has('to')?[]:Array.from({length:100},(_,i)=>{const v=base(n)+Math.sin(i/5)*step*8;return {openTime:new Date(t-(99-i)*w).toISOString(),open:v,high:v+step,low:v-step,close:v+step/2,tickVolume:3,isOpen:i===99};})};}
 else if(meta(parts[1]))data=tick(parts[1]);else return r.fulfill({status:404,headers:cors,json:{error:'fixture only'}});
 return r.fulfill({status:200,headers:cors,json:data});});
 await page.route(api,async r=>{const req=r.request(),headers={'access-control-allow-origin':origin,'access-control-allow-headers':'authorization, content-type','access-control-allow-methods':'POST, OPTIONS'};
 if(req.method()==='OPTIONS')return r.fulfill({status:204,headers});
 const m=req.postDataJSON();assert.equal(req.headers().authorization,'Bearer fixture.owner.token');if(!authorized)return r.fulfill({status:403,headers,json:{error:'revoked'}});
 let html=renderWorkspace(origin,m.nonce||'fixture-check-nonce').replace('const drawingSession=createDrawingSession();','const drawingSession=createDrawingSession();window.fixtureDraw=drawingSession;').replace("const chart=createPineChart(document.getElementById('chart'));","const chart=createPineChart(document.getElementById('chart'));window.fixtureChart=chart;");
 return r.fulfill({status:200,headers,json:m.mode==='check'?{allowed:true}:{html,centralHistoryAvailable:false}});});
 await page.goto(origin+'/advancedcharts/');
 const pane=i=>page.frameLocator('#private-chart-host iframe:nth-child('+i+')'),body=i=>pane(i).locator('body');
 const ready=async i=>{await pane(i).locator('#history-status[data-first]').waitFor({state:'attached',timeout:45000});await pane(i).locator('.drawing-note').filter({hasText:'Cloud saved'}).waitFor({state:'attached',timeout:30000});await body(i).evaluate(()=>new Promise((resolve,reject)=>{const end=Date.now()+10000;function check(){if(window.fixtureDraw?.ready())return resolve();if(Date.now()>end)return reject(Error('Drawing session not ready'));requestAnimationFrame(check);}check();}));};
 const state=async i=>body(i).evaluate(()=>({rows:window.fixtureDraw.rows(),ready:window.fixtureDraw.ready(),status:document.querySelector('.drawing-note').textContent}));
 async function count(i,n){await body(i).evaluate((_,n)=>new Promise((resolve,reject)=>{const end=Date.now()+10000;function check(){if(window.fixtureDraw.ready()&&window.fixtureDraw.rows().length===n)return resolve();if(Date.now()>end)return reject(Error('Drawing count mismatch '+window.fixtureDraw.rows().length+' expected '+n));requestAnimationFrame(check);}check();}),n);}
 const grid=page.locator('#workspace-grid');await ready(1);
 await grid.selectOption('2');await page.locator('#private-chart-host[data-grid="2"]').waitFor();await ready(2);
 await mkdir('premium-editor-evidence/integrated',{recursive:true});await page.screenshot({path:'premium-editor-evidence/integrated/dual-pane.png'});
 assert.equal(await page.locator('#private-chart-host iframe').nth(1).getAttribute('data-analysis-only'),'false');
 async function draw(i){const f=pane(i);await f.locator('[data-drawing="rectangle"]').click();await f.locator('#chart').click({position:{x:120,y:110}});await f.locator('#chart').click({position:{x:230,y:180}});}
 await draw(1);await count(1,1);await count(2,1);assert.deepEqual((await state(1)).rows,(await state(2)).rows);
 await draw(2);await count(1,2);await count(2,2);assert.equal(new Set((await state(1)).rows.map(r=>r.id)).size,2);
 const id=(await state(2)).rows[0].id;
 // Actual session mutation methods are exposed only in this isolated harness to force an exact concurrent race.
 await body(2).evaluate((_,id)=>window.fixtureDraw.patch(id,{color:'#089981'}),id);
 await page.waitForFunction(id=>JSON.parse(sessionStorage.getItem('fixture-drawings'))['owner:XAUUSD:1'].find(r=>r.id===id)?.color==='#089981',id);
 await body(1).evaluate((_,id)=>new Promise((resolve,reject)=>{const end=Date.now()+10000;function poll(){if(window.fixtureDraw.ready()&&window.fixtureDraw.rows().find(r=>r.id===id)?.color==='#089981')return resolve();if(Date.now()>end)return reject(Error('Edit not synchronized'));requestAnimationFrame(poll);}poll();}),id);
 await Promise.all([body(1).evaluate((_,id)=>window.fixtureDraw.patch(id,{color:'#2962ff'}),id),body(2).evaluate((_,id)=>window.fixtureDraw.patch(id,{color:'#f23645'}),id)]);
 await page.waitForFunction(()=>JSON.parse(sessionStorage.getItem('fixture-drawings')||'{}')['owner:XAUUSD:1']?.some(r=>['#2962ff','#f23645'].includes(r.color)));
 let conflicted=0;for(let j=0;j<60&&!conflicted;j++){for(const i of [1,2])if((await state(i)).status==='Unsaved drawings')conflicted=i;if(!conflicted)await page.waitForTimeout(100);}
 assert.ok(conflicted,'Concurrent stale save must surface an unsaved conflict');const persisted=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('fixture-drawings'))['owner:XAUUSD:1']);
 await body(conflicted).evaluate(()=>{document.getElementById('draw-reload').click();document.getElementById('draw-reload').click();});await ready(conflicted);assert.deepEqual((await state(conflicted)).rows,persisted);
 // A coordinate dialog opened before another pane changes anchors must not overwrite those new anchors.
 await body(1).evaluate((_,id)=>{const select=document.getElementById('draw-select');select.value=id;select.dispatchEvent(new Event('change'));document.getElementById('floating-settings').click();document.querySelector('[data-drawing-tab="coordinates"]').click();},id);
 const shifted=(await state(2)).rows.find(r=>r.id===id).points.map(p=>({...p,price:p.price+.25}));await body(2).evaluate((_,v)=>window.fixtureDraw.patch(v.id,{points:v.points}),{id,points:shifted});
 await body(1).evaluate((_,v)=>new Promise((resolve,reject)=>{const end=Date.now()+10000;function check(){const row=window.fixtureDraw.rows().find(r=>r.id===v.id);if(window.fixtureDraw.ready()&&JSON.stringify(row?.points)===JSON.stringify(v.points))return resolve();if(Date.now()>end)return reject(Error('Remote anchors not received'));requestAnimationFrame(check);}check();}),{id,points:shifted});
 await pane(1).locator('#apply-coordinates').click();assert.match(await pane(1).locator('#coordinate-error').innerText(),/changed anchors/);assert.deepEqual((await state(1)).rows.find(r=>r.id===id).points,shifted);await pane(1).locator('#drawing-dialog .dialog-close').click();
 await body(2).evaluate((_,id)=>window.fixtureDraw.erase(id),id);await count(1,1);await ready(2);await body(2).evaluate(()=>window.fixtureDraw.undo());await count(1,2);await ready(2);await body(2).evaluate(()=>window.fixtureDraw.redo());await count(1,1);await ready(2);
 await grid.selectOption('4');await page.locator('#private-chart-host[data-grid="4"]').waitFor();for(let i=1;i<=4;i++){await ready(i);await count(i,1);}
 await draw(4);for(let i=1;i<=4;i++)await count(i,2);
 // Separate instrument books and shared same-symbol drawings across timeframes.
 await pane(2).locator('#symbol-open').click();await pane(2).locator('#symbol-results [data-symbol="EURUSD"]').click();await pane(2).locator('#displayed-timeframe[data-symbol="EURUSD"]').waitFor();await ready(2);await count(2,0);await count(1,2);
 await pane(2).locator('#interval-open').click();await pane(2).locator('#interval-list').getByRole('button',{name:'5m',exact:true}).click();await pane(2).locator('#displayed-timeframe[data-displayed-resolution="5"]').waitFor();await ready(2);await count(2,0);
 // Persist independently scoped settings and selected symbols using real chart autosave.
 async function autosave(i){const f=pane(i);if(await f.locator('#layout-open').isVisible())await f.locator('#layout-open').click();else{await f.locator('#more-open').click();await f.locator('#layouts-more').click();}await f.locator('#workspace-autosave').check();await f.locator('#layout-dialog .dialog-close').click();}
 await autosave(1);await autosave(2);await pane(2).locator('#indicators-open').click();await pane(2).locator('#indicator-add').click();await pane(2).locator('#indicator-dialog .dialog-close').click();
 if(await pane(2).locator('#chart-theme').isVisible())await pane(2).locator('#chart-theme').click();else{await pane(2).locator('#more-open').click();await pane(2).locator('#theme-more').click();}
 await body(2).evaluate(()=>{const zone=document.getElementById('timezone-bottom');zone.value='Asia/Kuala_Lumpur';zone.dispatchEvent(new Event('change'));const rows=window.fixtureChart.displayedRows();window.fixtureChart.navigate(rows[10].time,rows[30].time);});await pane(2).locator('#data-open').click();
 await page.waitForFunction(()=>{const p=JSON.parse(localStorage.getItem('psp-private-chart-preferences-v1:owner-pane-2')||'{}');return p.workspaceSnapshot?.symbol==='EURUSD'&&p.workspaceSnapshot?.resolution==='5'&&p.workspaceSnapshot.indicators.length===1&&p.workspaceSnapshot.range?.from>0&&p.workspaceSnapshot.settings.timezone==='Asia/Kuala_Lumpur'&&p.sidebar?.panel==='data'&&p.sidebar.open&&p.theme==='dark';});
 await mkdir('premium-editor-evidence/integrated',{recursive:true});await page.screenshot({path:'premium-editor-evidence/integrated/four-pane.png'});
 await page.reload();await page.locator('#private-chart-host[data-grid="4"]').waitFor({timeout:60000});await ready(1);await count(1,2);await pane(2).locator('#displayed-timeframe[data-symbol="EURUSD"][data-displayed-resolution="5"]').waitFor({timeout:45000});await ready(2);await count(2,0);assert.equal(await body(2).getAttribute('data-theme'),'dark');assert.equal(await pane(2).locator('#timezone-bottom').inputValue(),'Asia/Kuala_Lumpur');await pane(2).locator('#side-panel:not([hidden])').waitFor();assert.equal(await pane(2).locator('#side-title').innerText(),'Data window');assert.ok(await body(2).evaluate(()=>window.fixtureChart.captureViewport()?.following===false));await pane(2).locator('#side-close').click();await pane(2).locator('#indicators-open').click();assert.equal(await pane(2).locator('.indicator-row').count(),1);await pane(2).locator('#indicator-dialog .dialog-close').click();
 await grid.selectOption('1');await page.locator('#private-chart-host[data-grid="1"]').waitFor();await ready(1);
 // Comparison uses the actual shared transport code, deterministic wire fixture, not real provider ticks.
 await pane(1).locator('#compare-top').click();await pane(1).locator('#compare-symbol').selectOption('EURUSD');await pane(1).locator('#compare-load').click();await pane(1).locator('#chart[data-compare-symbol="EURUSD"]').waitFor({state:'attached'});await pane(1).locator('#compare-dialog .dialog-close').click();
 const quote=tick('EURUSD');await body(1).evaluate((_,q)=>{for(const h of window.fixtureHubs.filter(h=>h.running))h.emit('ReceiveTick',q);},tick('EURUSD',Date.now()-60000));assert.match(await pane(1).locator('#compare-summary').innerText(),/snapshot/i);const transport=await body(1).evaluate((_,q)=>{const hubs=window.fixtureHubs.filter(h=>h.running);for(const h of hubs)h.emit('ReceiveTick',q);return {hubs:hubs.length,calls:hubs.flatMap(h=>h.calls)};},quote);assert.equal(transport.hubs,1);assert.ok(transport.calls.some(c=>c[0]==='Subscribe'&&c[1].includes('EURUSD')));
 await pane(1).locator('#compare-summary').filter({hasText:'Live midpoint'}).waitFor({timeout:10000});assert.ok(await body(1).evaluate(()=>{const price=window.fixtureChart.priceAt(20);return price>3600&&price<3800;}),'Comparison must not compress primary scale');
 await body(1).evaluate(()=>{for(const h of window.fixtureHubs.filter(h=>h.running)){h.running=false;h.closed?.();}});await pane(1).locator('#compare-summary').filter({hasText:'snapshot'}).waitFor({timeout:15000});await body(1).evaluate(()=>new Promise((resolve,reject)=>{const end=Date.now()+20000;function check(){if(window.fixtureHubs.some(h=>h.running&&h.calls.some(c=>c[0]==='Subscribe'&&c[1].includes('EURUSD'))))return resolve();if(Date.now()>end)return reject(Error('Comparison subscription did not reconnect'));setTimeout(check,100);}check();}));await body(1).evaluate((_,q)=>{for(const h of window.fixtureHubs.filter(h=>h.running))h.emit('ReceiveTick',q);},tick('EURUSD'));await pane(1).locator('#compare-summary').filter({hasText:'Live midpoint'}).waitFor({timeout:10000});
 await pane(1).locator('#compare-top').click();await pane(1).locator('#compare-remove').click();await pane(1).locator('#compare-dialog .dialog-close').click();assert.equal(await pane(1).locator('#chart').getAttribute('data-compare-symbol'),null);
 await grid.selectOption('2');await page.locator('#private-chart-host[data-grid="2"]').waitFor();await page.locator('#sync-timeframe').check();await page.waitForFunction(()=>JSON.parse(localStorage.getItem('psp-private-chart-shell-v1:owner')).sync===true);
 await page.evaluate(()=>window.fixtureAuth('SIGNED_OUT',null));await page.locator('#access-state').filter({hasText:'Sign in required'}).waitFor();assert.equal(await page.locator('#private-chart-host iframe').count(),0);
 await page.reload();await page.locator('#private-chart-host[data-grid="2"]').waitFor({timeout:60000});assert.equal(await page.locator('#sync-timeframe').isChecked(),true);await ready(1);await count(1,2);await ready(2);const primaryRes=await pane(1).locator('#displayed-timeframe').getAttribute('data-displayed-resolution');await pane(2).locator('#displayed-timeframe[data-displayed-resolution="'+primaryRes+'"]').waitFor({timeout:15000});
 authorized=false;await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await page.locator('#access-state').filter({hasText:'Access denied'}).waitFor({timeout:20000});assert.equal(await page.locator('#private-chart-host iframe').count(),0);
 assert.deepEqual(errors,[]);console.log('INTEGRATED_PANE_ACCEPTANCE PASS: actual candidate shell and chart, one/two/four panes, shared persisted drawing changes, conflict rejection/reload, undo/redo, symbol isolation, scoped autosave, refresh, signout, revocation and shared comparison fixture. Controlled auth/storage/provider inputs; not production or genuine live prices.');
}catch(error){
 console.error('INTEGRATED_DIAGNOSTICS',JSON.stringify(diagnostics));
 for(const frame of page.frames()){
  try{console.error('FRAME_STATE',JSON.stringify(await frame.evaluate(()=>({history:document.querySelector('#history-status')?.textContent?.slice(0,200),first:document.querySelector('#history-status')?.getAttribute('data-first'),chart:!!document.querySelector('#chart'),ready:document.readyState,access:document.querySelector('#access-state')?.textContent?.slice(0,100)}))));}catch{console.error('FRAME_STATE unavailable');}
 }
 throw error;
}finally{await browser.close();}
