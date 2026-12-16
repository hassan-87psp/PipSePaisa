import assert from 'node:assert/strict';
import {readFile,mkdir} from 'node:fs/promises';
import {chromium} from 'playwright';
const origin='https://www.pipsepaisa.com',root=process.cwd(),api='https://pipsepaisa-api.vercel.app/api/private-chart';
const browser=await chromium.launch({headless:true});
try{
 for(const mode of ['guest','other','owner','stalled']){
  const page=await browser.newPage({viewport:{width:1440,height:900}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route(origin+'/**',async route=>{
   const p=new URL(route.request().url()).pathname;
   if(p==='/advancedcharts/'||p==='/advancedcharts/index.html')return route.fulfill({contentType:'text/html',body:(await readFile(root+'/advancedcharts/index.html','utf8')).replace(/<script defer src="https:\/\/cdn\.jsdelivr\.net[^"]+"><\/script>/,'<script src="/fixture-auth.js"></script>')});
   if(p==='/fixture-auth.js')return route.fulfill({contentType:'application/javascript',body:'window.supabase={createClient(){return {rpc(name,args){window.fixtureArchiveCalls=(window.fixtureArchiveCalls||0)+1;if(name==="psp_private_chart_access_v1")return Promise.resolve({data:true});if(name!=="psp_market_archive_older_v1")return Promise.resolve({error:true});return Promise.resolve({data:{compatible:true,provider:"biquote",symbol:args.p_symbol,interval:args.p_interval,continuityGuaranteed:false,bars:[{openTime:new Date(args.p_before-60000).toISOString(),open:99,high:102,low:98,close:100,tickVolume:5,source:args.p_source,isOpen:false}]}})},auth:{getSession:async()=>window.fixtureSessionStalled!==false&&'+JSON.stringify(mode==='stalled')+'?new Promise(()=>{}):({data:{session:'+ (['guest','stalled'].includes(mode)?'null':JSON.stringify({access_token:'fixture.'+mode+'.token',user:{id:mode}}))+'}}),onAuthStateChange(fn){window.fixtureAuth=fn;return {data:{subscription:{unsubscribe(){}}}}},getUser:async()=>({data:{user:{id:'+JSON.stringify(mode)+'}}})}}}};'});
   if(p.startsWith('/advancedcharts/'))return route.fulfill({contentType:p.endsWith('.html')?'text/html':p.endsWith('.css')?'text/css':'application/javascript',body:await readFile(root+p,'utf8')});
   return route.abort();
  });
  let requests=0,goldRequests=0,centralRequests=0;
  await page.route(api,async route=>{
   const req=route.request();if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:{'access-control-allow-origin':origin,'access-control-allow-methods':'POST, OPTIONS','access-control-allow-headers':'authorization, content-type'}});
   const header=req.headers().authorization,body=req.postDataJSON();if(body.mode==='gold-history')goldRequests++;else if(body.mode==='central-history'){if(body.query.target==='H1')centralRequests++;}else requests++;
   assert.equal(header,'Bearer fixture.'+mode+'.token');
   if(mode==='owner'&&body.mode==='workspace'&&requests===1)return route.fulfill({status:503,headers:{'access-control-allow-origin':origin},json:{error:'Transient connection unavailable'}});
   if(mode!=='owner')return route.fulfill({status:403,headers:{'access-control-allow-origin':origin},json:{error:'Access denied'}});
   if(body.mode==='gold-history')return route.fulfill({status:200,headers:{'access-control-allow-origin':origin},json:{symbol:'XAUUSD',provider:'histdata',priceBasis:'bid',resolution:body.query.resolution,live:false,mode:'historical-only',bars:[],nextBefore:null}});
   if(body.mode==='central-history'){
    const q=body.query;if(q.target!=='H1')return route.fulfill({status:503,headers:{'access-control-allow-origin':origin},json:{error:'Fixture fallback'}});const provider=q.source,base=Date.UTC(2025,0,1),shared={instrument:'XAUUSD',resolution:q.target,provider,upstreamSource:provider,priceBasis:'bid',calendarId:'UTC',sourceTimezone:'UTC',sourceSymbol:'XAUUSD',volumeType:'unknown',volume:null,closed:true,completion:'closed'};
    const row=(openTime,open)=>({...shared,openTime,endTime:openTime+3600000,open,high:open+3,low:open-1,close:open+1});
    return route.fulfill({status:200,headers:{'access-control-allow-origin':origin},json:{symbol:q.symbol,target:q.target,provider,seriesId:provider==='biquote'?61:29114,upstreamSource:provider,priceBasis:'bid',calendarId:'UTC',origin:'native',sourceResolution:'H1',continuityGuaranteed:false,previousCursor:null,nextCursor:null,bars:provider==='biquote'?[row(base+3600000,202)]:[row(base,100),row(base+3600000,101)]}});
   }
   const html='<!doctype html><meta name="psp-drawing-nonce" content="'+body.nonce+'"><p id="fixture-chart">Authorized protected chart</p>';
   return route.fulfill({status:200,headers:{'access-control-allow-origin':origin},json:body.mode==='check'?{allowed:true}:{html,centralHistoryAvailable:true}});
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
   assert.equal(await page.locator('header').count(),0);assert.equal(await page.locator('#editor-bar').evaluate(e=>e.getBoundingClientRect().height),34);
   await page.locator('#pine-toggle').click();assert.equal(await page.locator('#editor-resize').isVisible(),true);
   const before=await page.locator('#private-editor').evaluate(e=>e.getBoundingClientRect().height);
   await page.locator('#editor-resize').focus();await page.keyboard.press('ArrowUp');assert.ok(await page.locator('#private-editor').evaluate(e=>e.getBoundingClientRect().height)>before);
   await page.locator('#pine-toggle').click();assert.equal(await page.locator('#private-editor').isVisible(),false);
   // Check actual shell rendering in both themes via the existing nonce-checked bridge.
   await mkdir('premium-editor-evidence/workspace-shell',{recursive:true});
   const shellVisual=[];
   for(const [width,height] of [[1920,1080],[1440,900],[1366,768],[1024,768],[768,1024],[430,932],[390,844],[360,800],[844,390]]){
    await page.setViewportSize({width,height});
    for(const theme of ['light','dark']){
     await archiveFrame.locator('body').evaluate((_,theme)=>parent.postMessage({type:'psp-chart-theme',nonce:document.querySelector('meta[name=psp-drawing-nonce]').content,theme},'https://www.pipsepaisa.com'),theme);
     await page.locator('body[data-theme="'+theme+'"]').waitFor();
     const d=await page.locator('#editor-bar').evaluate(e=>({bar:e.clientWidth,scroll:e.scrollWidth,height:e.getBoundingClientRect().height,body:document.body.clientWidth,bodyScroll:document.body.scrollWidth,chart:document.getElementById('private-chart-host').clientHeight,icons:[...e.querySelectorAll('svg')].every(x=>x.getAttribute('viewBox')==='0 0 24 24')}));
     assert.ok(d.height===34&&d.bodyScroll<=d.body+1&&d.chart>0&&d.icons,JSON.stringify({width,height,theme,...d}));
     for(const id of ['pine-toggle','workspace-grid','sync-timeframe','workspace-fullscreen','back']){
      const control=page.locator('#'+id);await control.scrollIntoViewIfNeeded();const box=await control.boundingBox();
      assert.ok(box&&box.x>=-1&&box.x+box.width<=width+1,id+' unreachable');
     }
     await page.locator('#editor-bar').evaluate(e=>e.scrollLeft=0);
     await page.screenshot({path:'premium-editor-evidence/workspace-shell/'+width+'x'+height+'-'+theme+'.png'});shellVisual.push({width,height,theme,...d});
    }
   }
   await page.setViewportSize({width:1440,height:900});
   await archiveFrame.locator('body').evaluate(()=>parent.postMessage({type:'psp-chart-theme',nonce:document.querySelector('meta[name=psp-drawing-nonce]').content,theme:'light'},'https://www.pipsepaisa.com'));
   await page.locator('body[data-theme="light"]').waitFor();
   console.log('OWNER_SHELL_VISUAL_ACCEPTANCE',JSON.stringify(shellVisual));
   const native=await iframe.elementHandle();
   assert.equal(await page.locator('#gold-history-toggle').isVisible(),false);
   assert.equal(await page.locator('#private-chart-host').isVisible(),true);
   const unified=await archiveFrame.locator('body').evaluate(()=>new Promise((resolve,reject)=>{
    const nonce=document.querySelector('meta[name=psp-drawing-nonce]').content,timer=setTimeout(()=>reject(Error('Unified reply timeout')),5000);
    const receive=e=>{if(e.source!==parent||e.origin!=='https://www.pipsepaisa.com'||e.data?.type!=='psp-unified-gold-result'||e.data.nonce!==nonce||e.data.requestId!==41)return;clearTimeout(timer);window.removeEventListener('message',receive);resolve(e.data);};
    window.addEventListener('message',receive);parent.postMessage({type:'psp-unified-gold-request',nonce,requestId:41,query:{symbol:'XAUUSD',target:'H1',before:Date.UTC(2025,0,2),limit:10}},'https://www.pipsepaisa.com');
   }));
   assert.equal(unified.ok,true);assert.equal(unified.bars.length,2);assert.equal(unified.bars[1].provider,'biquote');assert.equal(unified.bars[1].close,203);
   assert.equal(await native.evaluate(e=>e.isConnected),true);
   assert.equal(await page.locator('#private-chart-host').isVisible(),true);
   assert.equal(await page.locator('iframe[title="Private Gold historical chart"]').count(),0);
   assert.equal(goldRequests,0);assert.equal(centralRequests,2);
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
   assert.match(await page.locator('#access-state').innerText(),/Sign in required/);assert.equal(await page.locator('#private-chart-host iframe').count(),0);assert.equal(requests,7);
  }else if(mode==='stalled'){
   await page.locator('#access-state').filter({hasText:'Secure session check timed out'}).waitFor({timeout:15000});
   assert.equal(await page.locator('#retry-access').isVisible(),true);assert.equal(await page.locator('#login').isVisible(),true);assert.equal(requests,0);assert.equal(await page.locator('iframe').count(),0);
   await page.evaluate(()=>window.fixtureSessionStalled=false);await page.locator('#retry-access').click();await page.locator('#access-state').filter({hasText:'Sign in required'}).waitFor();assert.equal(requests,0);
  }else{
   await page.locator('#access-state').filter({hasText:mode==='guest'?'Sign in required':'Access denied'}).waitFor();
   assert.equal(await page.locator('iframe').count(),0);assert.equal(await page.locator('#owner-workspace').isVisible(),false);assert.equal(requests,mode==='guest'?0:1);
  }
  assert.deepEqual(errors,[]);await page.close();
 }
 console.log('PASS actual owner shell browser: guest/other denied, authorized iframe opaque, logout immediately destroys workspace; credentials not passed to iframe. Controlled auth fixture only.');
}finally{await browser.close();}
