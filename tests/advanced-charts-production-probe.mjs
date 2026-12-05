import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import { chromium } from 'playwright';
// Confirm already released drawing and private Pine storage assets before browser acceptance.
const site='https://www.pipsepaisa.com';
 // The production release contract is pinned to the deployed Pages revision.
 // Update expected blob IDs only when another independently accepted chart release is deployed.
 const deployedBlobs={
  'advanced-chart-preview/biquote-core.js':'e0dcfdaa4bd2d67f90f2aecbadd0e6723c6aabe8',
  'advanced-chart-preview/chart-core.js':'60da845478d9738f84bc7b851a26888a14115333',
  'advanced-chart-preview/index.html':'9767c58c34fcb7c5dfa13e5b0b849bd7a001878c',
  'advanced-chart-preview/preview.js':'cc78601a2e09c95d1fd4ad8e2e4183aaa091e709'
 };
 for(const [path,expected] of Object.entries(deployedBlobs)){
  const response=await fetch(site+'/'+path+'?psp-release=83c5ef7d',{cache:'no-store',signal:AbortSignal.timeout(30000)});
  assert.ok(response.ok,'Deployed chart asset unavailable: '+path);
  if(path.endsWith('.js'))assert.match(response.headers.get('content-type')||'',/(?:javascript|ecmascript)/i);
  const bytes=Buffer.from(await response.arrayBuffer());
  const actual=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
  assert.equal(actual,expected,'Deployed chart asset differs from approved release: '+path);
 }
 console.log('PASS four actual deployed chart assets match Git blob identities of production release 83c5ef7d');
 const metadataResponse=await fetch(site+'/advanced-chart-preview/provider-capabilities.json?psp-release=7a3cc477',{cache:'no-store',signal:AbortSignal.timeout(30000)});
 assert.ok(metadataResponse.ok,'Provider capability metadata unavailable');
 const metadataBytes=Buffer.from(await metadataResponse.arrayBuffer());
 assert.equal(createHash('sha1').update('blob '+metadataBytes.length+'\0').update(metadataBytes).digest('hex'),'bd87b4b6490d931fe1aa1898d0938afb8d75a47f');
 const metadata=JSON.parse(metadataBytes.toString('utf8'));
 assert.equal(metadata.providers.length,15);
 assert.equal(metadata.providers.filter(x=>x.activation==='disabled').length,14);
 assert.equal(metadata.providers.find(x=>x.id==='biquote').activation,'existing-only');
 for(const row of metadata.providers)assert.deepEqual(Object.keys(row).sort(),['activation','approval','assetClasses','history','id','name','streaming','technical']);
 console.log('PASS actual deployed provider metadata matches approved Git blob, 14 disabled, Biquote existing-only, no credential fields');


for(const path of ['/development/pine-workspace/drawing-frame-bridge.mjs','/development/pine-workspace/drawing-port.mjs','/development/pine-workspace/drawing-store.mjs','/development/pine-workspace/storage-only.mjs','/development/pine-workspace/private-store.mjs','/development/pine-workspace/editor.mjs']){
 const response=await fetch(site+path,{cache:'no-store',signal:AbortSignal.timeout(30000)});
 assert.ok(response.ok,'Production module missing: '+path);
 assert.match(response.headers.get('content-type')||'',/(?:javascript|ecmascript)/i,'Incorrect module MIME: '+path);
 assert.match(await response.text(),/export /);
}
const homepage=await fetch(site+'/',{cache:'no-store',signal:AbortSignal.timeout(30000)});
assert.ok(homepage.ok,'Public homepage unavailable');
assert.match(await homepage.text(),/PipSePaisa/i,'Unexpected homepage content');
console.log('PASS public homepage and deployed drawing/private Pine storage module availability (not authenticated CRUD)');
 // Actual anonymous Data API denial, with a fresh nonexistent owner and record ID.
 // Public publishable key only; no customer IDs or authenticated credentials are read.
 const loginHtml=await (await fetch(site+'/sign-in/',{signal:AbortSignal.timeout(30000)})).text();
 const api=loginHtml.match(/LANDING_SUPABASE_URL\s*=\s*['"]([^'"]+)['"]/)?.[1];
 const publicKey=loginHtml.match(/LANDING_SUPABASE_KEY\s*=\s*['"]([^'"]+)['"]/)?.[1];
 assert.equal(api,'https://etfolhinohgmskbfjoyh.supabase.co');assert.ok(publicKey?.startsWith('sb_publishable_'),'Published anon configuration unavailable');
 const nonexistentOwner=randomUUID(),nonexistentId=randomUUID();
 for(const table of ['psp_private_pine_scripts','psp_private_chart_drawings']){
  const script=table.endsWith('scripts'),filter='?user_id=eq.'+nonexistentOwner+(script?'&id=eq.'+nonexistentId:'&symbol=eq.XAUUSD&resolution=eq.1');
  const payload=script?{user_id:nonexistentOwner,id:nonexistentId,name:'Anonymous acceptance only',source:'//@version=6\nindicator("Anon")\nplot(close)',pine_version:6,enabled:false}:{user_id:nonexistentOwner,symbol:'XAUUSD',resolution:'1',drawings:[]};
  for(const method of ['GET','POST','PATCH','DELETE']){
   const target=api+'/rest/v1/'+table+(method==='POST'?'':filter);
   const response=await fetch(target,{method,headers:{apikey:publicKey,'Content-Type':'application/json',Prefer:'return=representation'},...(['POST','PATCH'].includes(method)?{body:JSON.stringify(method==='POST'?payload:script?{name:'Anonymous denied'}:{drawings:[]})}:{}),signal:AbortSignal.timeout(30000)});
   assert.ok([401,403].includes(response.status),table+' anonymous '+method+' must be denied; HTTP '+response.status);
  }
 }
 console.log('PASS actual production anonymous read/insert/update/delete denial for private scripts and drawings (synthetic nonexistent IDs only)');

const browser=await chromium.launch({headless:true});
try{
 for(const [timezoneId,viewport] of [['Asia/Kuala_Lumpur',{width:1440,height:900}],['Asia/Karachi',{width:390,height:844}]]){
  const page=await browser.newPage({timezoneId,viewport});const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('https://www.pipsepaisa.com/advanced-chart-preview/',{waitUntil:'domcontentloaded',timeout:30000});
  await page.waitForFunction(()=>typeof window.PSPMarketData?.createExistingBiquoteAdapter==='function',{},{timeout:20000});
  const protocol=await page.evaluate(()=>({capabilities:window.PSPMarketData.biquoteCapabilities,states:window.PSPMarketData.STATES}));
  assert.equal(protocol.capabilities.stream,true);assert.equal(protocol.capabilities.actualVolume,false);assert.equal(protocol.capabilities.tradedPrice,false);assert.equal(protocol.capabilities.pagination,false);assert.ok(protocol.states.includes('disposed'));
  console.log('PASS deployed common normalized adapter runtime',viewport.width);
  await page.waitForFunction(()=>typeof window.PSPParallelMarket?.createExistingBiquoteManager==='function',{},{timeout:20000});
  const parallel=await page.evaluate(()=>({limits:window.PSPParallelMarket.defaultLimits,hasManager:typeof window.PSPParallelMarket.createManager==='function'}));
  assert.equal(parallel.hasManager,true);assert.equal(parallel.limits.providers,3);assert.equal(parallel.limits.connectionsPerProvider,1);assert.equal(parallel.limits.queue,128);
  console.log('PASS deployed bounded parallel chart manager runtime',viewport.width);
  await page.waitForFunction(()=>typeof window.PSPProviderSelection?.createExistingBiquoteRouter==='function',{},{timeout:20000});
  const selection=await page.evaluate(async()=>{const api=window.PSPProviderSelection,router=api.createExistingBiquoteRouter();try{return {weights:api.defaults.weights,decision:router.selection('BTCUSD')};}finally{await router.dispose();}});
  assert.deepEqual(selection.weights,{freshness:.35,integrity:.25,stability:.20,completeness:.10,history:.10});assert.equal(selection.decision.selected,'biquote');assert.equal(selection.decision.scores[0].composite,null);
  await page.locator('#status[data-provider="biquote"]').waitFor({state:'attached',timeout:20000});
  console.log('PASS actual deployed Step 05 router, exact weights and sole-source attribution',viewport.width);
  await page.waitForFunction(()=>typeof window.PSPBiquoteCore?.createIncrementalEngine==='function'&&typeof window.PSPChartCore?.createFrameScheduler==='function',{},{timeout:20000});
  // Verify the actual deployed runtime exports, without injecting controlled quotes into the live chart.
  console.log('PASS deployed Step 06 incremental engine and frame scheduler runtime',viewport.width);




  await page.locator('#catalogue-status').filter({hasText:/Biquote recent catalogue/}).waitFor({timeout:30000});
  await page.locator('#instrument-category').selectOption('metals');await page.locator('#instrument-search').fill('silver');
  assert.equal(await page.locator('#symbol option[value="XAGUSD"]').count(),1);
  await page.locator('#instrument-search').fill('gold');assert.equal(await page.locator('#symbol option[value="XAUUSD"]').count(),1);
  await page.locator('#instrument-search').fill('');await page.locator('#instrument-category').selectOption('all');
  console.log('PASS actual deployed Step 08 recent catalogue search and category filtering',viewport.width);
  // Crypto avoids treating a normal weekend forex closure as a transport failure.
  const history=page.waitForResponse(r=>r.url().startsWith('https://biquote.io/api/BTCUSD/ohlc?')&&r.ok(),{timeout:45000});
  await page.locator('#symbol').selectOption('BTCUSD');await history;
  await page.locator('#status').filter({hasText:/^Live(?: · 1s)?$/}).waitFor({timeout:60000});
  await page.locator('#price').filter({hasText:/[0-9]/}).waitFor({timeout:30000});
  const first=await page.locator('#price').innerText();
  let moved=false;for(let i=0;i<60;i++){await page.waitForTimeout(500);if((await page.locator('#price').innerText())!==first){moved=true;break;}}
  assert.ok(moved,'Deployed live quote must change');assert.ok(await page.locator('#chart canvas').count(),'Deployed canvas absent');
  assert.equal(await page.locator('#chart a[href*="tradingview.com"],#chart #tv-attr-logo').count(),0,'Canvas attribution logo still rendered');
  const attribution=page.locator('.foot a[href="https://www.tradingview.com/"]');
  assert.ok(await attribution.isVisible(),'Required attribution link not visible');
  assert.match(await page.locator('.foot').innerText(),/Lightweight Charts/);
  assert.deepEqual(errors,[]);console.log('PASS deployed public chart and attribution',timezoneId,viewport.width);
  await page.close();
 }
 const guest=await browser.newPage();
 const response=await guest.goto('https://www.pipsepaisa.com/advancedcharts',{waitUntil:'domcontentloaded',timeout:30000});
 assert.ok(response&&response.ok(),'Production dashboard route unavailable');
 await guest.waitForURL(url=>url.pathname==='/dashboard/'||url.pathname==='/sign-in/',{timeout:20000});
 await guest.waitForTimeout(3000);
 assert.equal(await guest.locator('#pspAdvancedLiveHost iframe').count(),0,'Unauthenticated dashboard must not mount private workspace');
 console.log('PASS production guest route isolation; authenticated acceptance remains separate');
 await guest.close();
 // Public UI regression only: do not submit production login, signup, recovery or admin requests.
 const publicUi=await browser.newPage({viewport:{width:390,height:844}});
 const signIn=await publicUi.goto(site+'/sign-in/',{waitUntil:'domcontentloaded',timeout:30000});
 assert.ok(signIn?.ok());await publicUi.locator('#landingLoginEmail').waitFor({state:'visible',timeout:20000});
 assert.ok(await publicUi.locator('#landingLoginPassword').isVisible());
 await publicUi.getByRole('button',{name:'Forgot Password?',exact:true}).click();
 await publicUi.locator('#landingForgotEmail').waitFor({state:'visible'});
 assert.ok(await publicUi.locator('#landingForgotBtn').isVisible());
 await publicUi.getByRole('button',{name:'Back to Login →',exact:true}).click();
 await publicUi.locator('#landingSignupTab').click();
 await publicUi.locator('#landingSignupEmail').waitFor({state:'visible'});
 for(const selector of ['#landingSignupName','#landingSignupPhone','#landingSignupPassword','#landingSignupPassword2','#landingSignupBtn'])assert.ok(await publicUi.locator(selector).isVisible(),selector);
 const courses=await publicUi.goto(site+'/courses/',{waitUntil:'domcontentloaded',timeout:30000});
 assert.ok(courses?.ok());assert.match(await publicUi.title(),/course/i);
 const admin=await publicUi.goto(site+'/admin/',{waitUntil:'domcontentloaded',timeout:30000});
 assert.ok(admin?.ok());await publicUi.locator('#adminEmail').waitFor({state:'visible',timeout:20000});
 assert.ok(await publicUi.locator('#adminPassword').isVisible());
 await publicUi.close();
 console.log('PASS actual production public login/signup/password-recovery forms, courses and admin guest login; no authentication or email delivery claimed');

}finally{await browser.close();}
