import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const origin='https://www.pipsepaisa.com',root=process.cwd(),api='https://pipsepaisa-api.vercel.app/api/private-chart';
const browser=await chromium.launch({headless:true});
try{
 for(const mode of ['guest','other','owner']){
  const page=await browser.newPage({viewport:{width:1440,height:900}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route(origin+'/**',async route=>{
   const p=new URL(route.request().url()).pathname;
   if(p==='/advancedcharts/'||p==='/advancedcharts/index.html')return route.fulfill({contentType:'text/html',body:(await readFile(root+'/advancedcharts/index.html','utf8')).replace(/<script defer src="https:\/\/cdn\.jsdelivr\.net[^"]+"><\/script>/,'<script src="/fixture-auth.js"></script>')});
   if(p==='/fixture-auth.js')return route.fulfill({contentType:'application/javascript',body:'window.supabase={createClient(){return {rpc(name,args){window.fixtureArchiveCalls=(window.fixtureArchiveCalls||0)+1;if(name==="psp_private_chart_access_v1")return Promise.resolve({data:true});if(name!=="psp_market_archive_older_v1")return Promise.resolve({error:true});return Promise.resolve({data:{compatible:true,provider:"biquote",symbol:args.p_symbol,interval:args.p_interval,continuityGuaranteed:false,bars:[{openTime:new Date(args.p_before-60000).toISOString(),open:99,high:102,low:98,close:100,tickVolume:5,source:args.p_source,isOpen:false}]}})},auth:{getSession:async()=>({data:{session:'+ (mode==='guest'?'null':JSON.stringify({access_token:'fixture.'+mode+'.token',user:{id:mode}}))+'}}),onAuthStateChange(fn){window.fixtureAuth=fn;return {data:{subscription:{unsubscribe(){}}}}},getUser:async()=>({data:{user:{id:'+JSON.stringify(mode)+'}}})}}}};'});
   if(p.startsWith('/advancedcharts/'))return route.fulfill({contentType:p.endsWith('.html')?'text/html':p.endsWith('.css')?'text/css':'application/javascript',body:await readFile(root+p,'utf8')});
   return route.abort();
  });
  let requests=0,goldRequests=0;
  await page.route(api,async route=>{
   const req=route.request();if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':origin,'access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'authorization, content-type'}});
   const header=req.headers().authorization,body=req.postDataJSON();if(body.mode==='gold-history')goldRequests++;else requests++;
   assert.equal(header,'Bearer fixture.'+mode+'.token');
   if(mode!=='owner')return route.fulfill({status:403,headers:{'access-control-allow-origin':origin},json:{error:'Access denied'}});
   if(body.mode==='gold-history')return route.fulfill({status:200,headers:{'access-control-allow-origin':origin},json:{symbol:'XAUUSD',provider:'histdata',priceBasis:'bid',resolution:body.query.resolution,live:false,mode:'historical-only',bars:[],nextBefore:null}});
   const html='<!doctype html><meta name="psp-drawing-nonce" content="'+body.nonce+'"><p id="fixture-chart">Authorized protected chart</p>';
   return route.fulfill({status:200,headers:{'access-control-allow-origin':origin},json:body.mode==='check'?{allowed:true}:{html}});
  });
  await page.goto(origin+'/advancedcharts/');
  if(mode==='owner'){
   const iframe=page.locator('iframe[title="Private PipSePaisa Advanced Charts"]');await iframe.waitFor();
   assert.equal(await iframe.getAttribute('sandbox'),'allow-scripts allow-popups');await page.frameLocator('iframe').locator('#fixture-chart').waitFor();
   assert.equal(await page.locator('#pine-toggle').isEnabled(),true);assert.equal(await page.locator('#private-editor').isVisible(),false);
   assert.equal(await page.locator('#owner-workspace').isVisible(),true);
   // Real opaque child -> parent bridge -> controlled owner RPC -> validated child reply.
   const archiveFrame=page.frameLocator('iframe[title="Private PipSePaisa Advanced Charts"]');
   const historyReply=await archiveFrame.locator('body').evaluate(()=>new Promise((resolve,reject)=>{const nonce=document.querySelector('meta[name=psp-drawing-nonce]').content,before=Date.UTC(2025,0,1),timer=setTimeout(()=>reject(Error('Owner archive reply timeout')),3000);const receive=e=>{if(e.source!==parent||e.origin!=='https://www.pipsepaisa.com'||e.data?.type!=='psp-biquote-archive-result'||e.data.nonce!==nonce||e.data.requestId!==1)return;clearTimeout(timer);window.removeEventListener('message',receive);resolve(e.data);};window.addEventListener('message',receive);parent.postMessage({type:'psp-biquote-archive-request',nonce,requestId:1,query:{symbol:'XAUUSD',interval:'1m',before,limit:2,open:100,high:102,low:99,close:101,source:'not-reported'}},'https://www.pipsepaisa.com');}));
   assert.equal(historyReply.ok,true);assert.equal(historyReply.value.symbol,'XAUUSD');assert.equal(historyReply.value.bars[0].open,99);assert.equal(await page.evaluate(()=>window.fixtureArchiveCalls),1);

   await page.frameLocator('iframe').locator('body').evaluate(()=>{const nonce=document.querySelector('meta[name=psp-drawing-nonce]').content;window.prefReply=null;window.addEventListener('message',e=>{if(e.source===parent&&e.origin==='https://www.pipsepaisa.com'&&e.data?.type==='psp-preferences-result')window.prefReply=e.data;});parent.postMessage({type:'psp-preferences-save',nonce,requestId:'fixture-save',value:{theme:'dark',favoriteTools:['rectangle'],token:'not-stored'}},'https://www.pipsepaisa.com');});
   await page.frameLocator('iframe').locator('body').evaluate(()=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Preference acknowledgement timeout')),3000);const check=()=>{if(window.prefReply){clearTimeout(timer);resolve(window.prefReply);}else requestAnimationFrame(check);};check();})).then(r=>{assert.equal(r.ok,true);assert.equal(r.value.theme,'dark');assert.equal(r.value.token,undefined);});
   assert.match(await page.evaluate(()=>localStorage.getItem('psp-private-chart-preferences-v1:owner')),/rectangle/);
   assert.equal(await page.evaluate(()=>localStorage.getItem('psp-private-chart-preferences-v1:other')),null);
   assert.equal(await page.locator('header').count(),0);assert.equal(await page.locator('#editor-bar').evaluate(e=>e.getBoundingClientRect().height),32);
   await page.locator('#pine-toggle').click();assert.equal(await page.locator('#editor-resize').isVisible(),true);
   const before=await page.locator('#private-editor').evaluate(e=>e.getBoundingClientRect().height);
   await page.locator('#editor-resize').focus();await page.keyboard.press('ArrowUp');assert.ok(await page.locator('#private-editor').evaluate(e=>e.getBoundingClientRect().height)>before);
   await page.locator('#pine-toggle').click();assert.equal(await page.locator('#private-editor').isVisible(),false);
   const native=await iframe.elementHandle();await page.locator('#gold-history-toggle').click();assert.equal(await page.locator('#private-chart-host').isVisible(),false);const historical=page.locator('iframe[title="Private Gold historical chart"]');await historical.waitFor();assert.equal(await historical.getAttribute('sandbox'),'allow-scripts');
   const history=page.frameLocator('iframe[title="Private Gold historical chart"]');await history.locator('#status').filter({hasText:'No approved candles available'}).waitFor({timeout:45000});
   await page.locator('#saved-history-panel > button').click();await page.locator('#saved-history-state').filter({hasText:'Choose a dataset'}).waitFor();await page.locator('#saved-history-panel > button').click();
   await history.locator('#history-theme').click();assert.equal(await history.locator('body').getAttribute('data-theme'),'dark');await history.locator('#local-import-toggle').click();assert.match(await history.locator('#local-source-note').innerText(),/EV Trading Labs/);await history.locator('#history-theme').click();assert.equal(await history.locator('body').getAttribute('data-theme'),'light');
   await page.locator('#gold-history-toggle').click();assert.equal(await historical.count(),0);assert.equal(await native.evaluate(e=>e.isConnected),true);assert.equal(await page.locator('#private-chart-host').isVisible(),true);assert.equal(goldRequests,1);
   const grid=page.getByLabel('Chart layout',{exact:true});
   await grid.selectOption('2');await page.locator('#private-chart-host[data-grid="2"]').waitFor();
   assert.equal(await page.locator('#private-chart-host iframe').count(),2);
   const secondary=page.locator('iframe[title="Analysis chart 2"]');assert.equal(await secondary.getAttribute('sandbox'),'allow-scripts allow-popups');
   await page.frameLocator('iframe[title="Analysis chart 2"]').locator('#fixture-chart').waitFor();
   await page.frameLocator('iframe[title="Analysis chart 2"]').locator('body').evaluate(()=>{window.syncReceived=null;window.addEventListener('message',e=>{if(e.source===parent&&e.origin==='https://www.pipsepaisa.com'&&e.data?.type==='psp-chart-sync-timeframe'&&e.data.nonce===document.querySelector('meta[name=psp-drawing-nonce]').content)window.syncReceived=e.data.resolution;});});
   await page.locator('#sync-timeframe').check();
   await page.frameLocator('iframe[title="Private PipSePaisa Advanced Charts"]').locator('body').evaluate(()=>parent.postMessage({type:'psp-chart-timeframe',nonce:document.querySelector('meta[name=psp-drawing-nonce]').content,resolution:'15'},'https://www.pipsepaisa.com'));
   const synced=await page.frameLocator('iframe[title="Analysis chart 2"]').locator('body').evaluate(()=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Sync timeout')),3000);const check=()=>{if(window.syncReceived){clearTimeout(timer);resolve(window.syncReceived);}else requestAnimationFrame(check);};check();}));assert.equal(synced,'15');
   await page.frameLocator('iframe[title="Analysis chart 2"]').locator('body').evaluate(()=>parent.postMessage({type:'psp-chart-timeframe',nonce:document.querySelector('meta[name=psp-drawing-nonce]').content,resolution:'D'},'https://www.pipsepaisa.com'));
   await page.locator('#sync-timeframe').uncheck();await page.locator('#sync-timeframe').check();
   await page.frameLocator('iframe[title="Analysis chart 2"]').locator('body').evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
   assert.equal(await page.frameLocator('iframe[title="Analysis chart 2"]').locator('body').evaluate(()=>window.syncReceived),'15');

   await page.frameLocator('iframe[title="Analysis chart 2"]').locator('body').evaluate(()=>{const nonce=document.querySelector('meta[name=psp-drawing-nonce]').content;parent.postMessage({type:'psp-preferences-save',nonce,requestId:'secondary-save',value:{theme:'light'}},'https://www.pipsepaisa.com');});
   assert.match(await page.evaluate(()=>localStorage.getItem('psp-private-chart-preferences-v1:owner')),/"theme":"dark"/);
   await grid.selectOption('4');await page.locator('#private-chart-host[data-grid="4"]').waitFor();
   assert.equal(await page.locator('#private-chart-host iframe').count(),4);assert.equal(await iframe.count(),1);
   await grid.selectOption('1');assert.equal(await page.locator('#private-chart-host iframe').count(),1);
   await grid.selectOption('2');await page.locator('#private-chart-host[data-grid="2"]').waitFor();
   await page.evaluate(()=>window.fixtureAuth('SIGNED_OUT',null));assert.equal(await iframe.count(),0);assert.equal(await page.locator('#owner-workspace').isVisible(),false);
   assert.match(await page.locator('#access-state').innerText(),/Sign in required/);assert.equal(await page.locator('#private-chart-host iframe').count(),0);assert.equal(requests,6);
  }else{
   await page.locator('#access-state').filter({hasText:mode==='guest'?'Sign in required':'Access denied'}).waitFor();
   assert.equal(await page.locator('iframe').count(),0);assert.equal(await page.locator('#owner-workspace').isVisible(),false);assert.equal(requests,mode==='guest'?0:1);
  }
  assert.deepEqual(errors,[]);await page.close();
 }

 // Exercise the real dashboard workspace helpers and production CSS in a browser.
 {
  const core=await readFile(root+'/user-app-core-v29.js','utf8'),dashboard=await readFile(root+'/dashboard/index.html','utf8');
  const start=core.indexOf('  let pspOwnerNavEpoch='),end=core.indexOf('  async function pspInstallAdvancedChartsPreview()',start);
  assert.ok(start>=0&&end>start);
  const css=dashboard.match(/<style id="pspEmbeddedChartWorkspace">([\s\S]*?)<\/style>/)[1];
  const page=await browser.newPage({viewport:{width:1440,height:900}});let loads=0;
  await page.route(origin+'/**',async route=>{
   const path=new URL(route.request().url()).pathname;
   if(path==='/advancedcharts/'){loads++;return route.fulfill({contentType:'text/html',body:'<!doctype html><p id="fixture">Protected chart fixture</p>'});}
   return route.fulfill({contentType:'text/html',body:'<!doctype html><style>body{margin:0;--bg-main:white;--bg-sidebar:white;--text-primary:black;--border:#ddd}#mainApp{display:flex}#sidebar{width:260px;position:fixed;inset:0 auto 0 0}.main{flex:1;margin-left:260px}.topbar{height:64px}.page{display:none}@media(max-width:768px){.main{margin-left:0}#sidebar{display:none}}</style><style>'+css+'</style><div id="mainApp"><aside id="sidebar">Navigation</aside><main class="main"><div class="topbar">Header</div><div id="content"></div></main></div><script>let currentUser={id:"fixture"};function showPage(){};'+core.slice(start,end)+';window.openFixture=()=>{pspChartOwner="fixture";const p=pspEnsureEmbeddedChart();p.classList.add("active");document.body.classList.add("psp-chart-active");};</script>'});
  });
  await page.goto(origin+'/fixture-embedded-workspace/');
  assert.equal(await page.locator('iframe').count(),0);
  await page.evaluate(()=>window.openFixture());await page.frameLocator('iframe').locator('#fixture').waitFor();
  const iframe=page.locator('iframe');const first=await iframe.boundingBox();assert.ok(first.width>1100&&first.height>780);assert.equal(await page.locator('#sidebar').isVisible(),true);
  await iframe.evaluate(e=>e.dataset.identity='same-frame');
  await page.getByRole('button',{name:'Expand chart'}).click();const expanded=await iframe.boundingBox();assert.ok(expanded.width>first.width+200);assert.equal(await page.locator('#sidebar').isVisible(),false);
  await page.getByRole('button',{name:'Restore sidebar'}).click();assert.equal(await page.locator('#sidebar').isVisible(),true);
  await page.evaluate(()=>{document.getElementById('page-advancedcharts').requestFullscreen=undefined});
  await page.getByRole('button',{name:'Fullscreen',exact:true}).click();const full=await iframe.boundingBox();assert.ok(full.width>=1430&&full.height>=850);
  await page.getByRole('button',{name:'Exit fullscreen'}).click();assert.equal(await iframe.getAttribute('data-identity'),'same-frame');assert.equal(loads,1);
  await page.setViewportSize({width:390,height:844});const mobile=await iframe.boundingBox();assert.ok(mobile.width<=390&&mobile.height>700);
  await page.evaluate(()=>pspChartDispose());assert.equal(await iframe.count(),0);
  await page.close();
  console.log('PASS embedded dashboard browser geometry, single iframe, normal/expanded/fullscreen fallback, mobile and disposal');
 }
 console.log('PASS actual owner shell browser: guest/other denied, authorized iframe opaque, logout immediately destroys workspace; credentials not passed to iframe. Controlled auth fixture only.');
}finally{await browser.close();}
