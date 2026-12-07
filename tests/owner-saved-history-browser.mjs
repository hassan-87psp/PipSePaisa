import {chromium} from 'playwright';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const origin='https://www.pipsepaisa.com',profile=await mkdtemp(join(tmpdir(),'psp-saved-history-'));
const password='fixture-cache-passphrase-123',base=Date.UTC(2020,0,1)/1000;
const metadata={format:'psp-owned-history-v1',instrument:'XAUUSD',provider:'owner-created',upstream:'self-declared',resolution:'5',priceBasis:'bid',timezone:'UTC',rights:'owner-declared-private-persistence'};
const rows=Array.from({length:10000},(_,i)=>[base+i*300,1000+i%10,1002+i%10,999+i%10,1001+i%10]);
const file={name:'SYNTHETIC-owner-created-fixture.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({metadata,rows}))};
const uploads=[],errors=[];let context,page;
const html=`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/advancedcharts/owner-chart.css"><div id="gold-history-host" style="height:95vh"></div><script type="module">
import {mountGoldHistory} from '/advancedcharts/gold-history-bridge.mjs';
import {createSavedHistoryStore,parseOwnedHistory} from '/advancedcharts/owner-saved-history.mjs';
window.makeStore=createSavedHistoryStore;window.parseOwnedHistory=parseOwnedHistory;window.allowed=true;let dispose,epoch=0;
window.mount=(owner)=>{dispose?.();let n=++epoch;dispose=mountGoldHistory({client:{auth:{getSession:async()=>({data:{session:{user:{id:owner},access_token:'fixture-only'}}})},rpc:async()=>({data:window.allowed})},request:async()=>new Response(JSON.stringify({symbol:'XAUUSD',provider:'histdata',priceBasis:'bid',resolution:'60',live:false,mode:'historical-only',bars:[],nextBefore:null}),{status:200}),owner,isCurrent:()=>n===epoch&&window.allowed,host:document.getElementById('gold-history-host'),win:window,doc:document});};window.closeHistory=()=>{++epoch;dispose?.();};window.mount('owner-a');window.ready=true;
</script>`;
async function launch(){context=await chromium.launchPersistentContext(profile,{headless:true,viewport:{width:1440,height:900}});page=context.pages()[0]||await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!['GET','HEAD','OPTIONS'].includes(r.method()))uploads.push(r.url());});await context.route(origin+'/**',async route=>{const p=new URL(route.request().url()).pathname;if(p==='/advancedcharts/fixture')return route.fulfill({contentType:'text/html',body:html});if(!/^\/advancedcharts\/[a-zA-Z0-9._-]+$/.test(p))return route.abort();try{return route.fulfill({contentType:p.endsWith('.html')?'text/html':p.endsWith('.css')?'text/css':'application/javascript',body:await readFile('.'+p,'utf8')});}catch{return route.abort();}});await page.goto(origin+'/advancedcharts/fixture');await page.waitForFunction(()=>window.ready);await page.frameLocator('iframe').locator('#local-history-capacity').waitFor({state:'attached',timeout:60000});}
async function panel(){await page.locator('#saved-history-panel > button').click();await page.locator('#saved-history-state').filter({hasText:'Choose a dataset'}).waitFor();}
async function unlock(){await page.locator('#saved-history-passphrase').fill(password);await page.locator('#saved-history-open').click();await page.frameLocator('iframe').locator('#local-status').filter({hasText:'10,000 accessible saved candles'}).waitFor({timeout:45000});}
try{
 await launch();assert.equal(await page.locator('iframe').getAttribute('sandbox'),'allow-scripts');await panel();
 await page.locator('#saved-history-file').setInputFiles(file);await page.locator('#saved-history-rights').check();await page.locator('#saved-history-passphrase').fill(password);await page.locator('#saved-history-save').click();await page.locator('#saved-history-state').filter({hasText:'10,000 candles saved'}).waitFor({timeout:45000});
 await page.locator('#saved-history-passphrase').fill(password);await page.locator('#saved-history-inspect').click();await page.locator('#saved-history-details').filter({hasText:'Last saved UTC'}).waitFor();assert.match(await page.locator('#saved-history-details').innerText(),/10,000/);assert.match(await page.locator('#saved-history-usage').innerText(),/1 saved timeframe/);assert.equal(await page.frameLocator('iframe').locator('#local-chart canvas').count(),0);await page.locator('#saved-history-panel > button').click();assert.equal(await page.locator('#saved-history-details').isVisible(),false);await panel();
 await unlock();const child=page.frameLocator('iframe');await child.locator('#local-date-oldest').click();await child.locator('#local-ohlc-readout[data-time="'+base+'"]').waitFor();await child.locator('#local-date-latest').click();await child.locator('#local-ohlc-readout[data-time="'+rows.at(-1)[0]+'"]').waitFor();
 for(const width of [1440,768,390]){await page.setViewportSize({width,height:900});const bounds=await page.locator('#saved-history-panel').evaluate(e=>({scroll:e.scrollWidth,width:e.clientWidth}));assert.ok(bounds.scroll<=bounds.width+1,JSON.stringify({width,...bounds}));assert.equal(await page.locator('#saved-history-details').isVisible(),true);}
 await page.setViewportSize({width:1440,height:900});
 const stored=await page.evaluate(async()=>{const db=await new Promise((r,j)=>{const q=indexedDB.open('psp-private-history-v1');q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error);});const a=await new Promise((r,j)=>{const q=db.transaction('datasets').objectStore('datasets').getAll();q.onsuccess=()=>r(q.result);q.onerror=()=>j(q.error);});db.close();return a.map(x=>({keys:Object.keys(x),encrypted:x.cipher instanceof ArrayBuffer,bytes:x.cipher.byteLength,plaintext:JSON.stringify(x)}));});assert.equal(stored.length,1);assert.ok(stored[0].encrypted);assert.doesNotMatch(stored[0].plaintext,/fixture-cache-passphrase|fixture-only|owner-declared-private-persistence/);
 await page.evaluate(()=>{window.closeHistory();window.mount('owner-a');});await panel();await unlock();
 await page.reload();await page.waitForFunction(()=>window.ready);await panel();await unlock();
 await context.close();await launch();await panel();await unlock();
 await page.evaluate(()=>window.mount('owner-b'));await panel();assert.match(await page.locator('#saved-history-slot').innerText(),/No saved datasets/);assert.equal(await page.frameLocator('iframe').locator('#local-chart canvas').count(),0);
 await page.evaluate(()=>window.mount('owner-a'));await panel();await page.locator('#saved-history-passphrase').fill('wrong-fixture-passphrase');await page.locator('#saved-history-open').click();await page.locator('#saved-history-state').filter({hasText:'Wrong passphrase or corrupted'}).waitFor();
 await unlock();await page.evaluate(()=>window.closeHistory());assert.equal(await page.locator('iframe').count(),0);assert.equal(await page.locator('#saved-history-passphrase').count(),0);
 const result=await page.evaluate(async({metadata,password,base})=>{
  const yes=async()=>true,store=window.makeStore({owner:'fixture-large',authorize:yes,name:'psp-isolated-storage-acceptance'}),deny=window.makeStore({owner:'fixture-large',authorize:async()=>false,name:'psp-isolated-storage-acceptance'});
  const dataset=(n,resolution='1')=>{const data=new Float64Array(n*5),width=resolution==='1'?60:300;for(let i=0;i<n;i++)data.set([base+i*width,1000,1002,999,1001],i*5);return{metadata:{...metadata,resolution},data};};
  const rejected=async(fn)=>{try{await fn();return false;}catch{return true;}};
  const start=performance.now();await store.save(dataset(500000),password);const saveMs=Math.round(performance.now()-start);let t=performance.now();const restored=await store.open('1',password),openMs=Math.round(performance.now()-t);if(restored.metadata.count!==500000||restored.data.length!==2500000)throw Error('large restore mismatch');
  const unauthorized=await rejected(()=>deny.open('1',password));const other=window.makeStore({owner:'other',authorize:yes,name:'psp-isolated-storage-acceptance'});const crossAccount=await rejected(()=>other.open('1',password));
  const small=window.makeStore({owner:'fixture-large',authorize:yes,name:'psp-isolated-storage-acceptance',maxBytes:1024});const quota=await rejected(()=>small.save(dataset(1000),password));
  const abort=new AbortController(),original=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){const q=original.apply(this,args);abort.abort();return q;};let interrupted;try{interrupted=await rejected(()=>store.save(dataset(1000),password,{signal:abort.signal}));}finally{IDBObjectStore.prototype.put=original;}
  const retained=(await store.open('1',password)).metadata.count===500000;
  await store.save(dataset(1000),password);const replaced=(await store.open('1',password)).metadata.count===1000;
  const wrong=await rejected(()=>store.open('1','wrong-fixture-passphrase'));
  const corrupt=await new Promise((resolve,reject)=>{const q=indexedDB.open('psp-isolated-storage-acceptance');q.onerror=()=>reject(q.error);q.onsuccess=()=>{const db=q.result,tx=db.transaction('datasets','readwrite'),s=tx.objectStore('datasets'),key=JSON.stringify(['fixture-large','1']),r=s.get(key);r.onsuccess=()=>{const record=r.result;new Uint8Array(record.cipher)[0]^=1;s.put(record);};tx.oncomplete=()=>{db.close();resolve(true);};tx.onabort=()=>{db.close();reject(tx.error);};};});
  const corruption=corrupt&&await rejected(()=>store.open('1',password));
  await store.remove('1');const deleted=(await store.list()).length===0;await store.save(dataset(1000),password);await store.clear();const cleared=(await store.list()).length===0;
  const wrongSource=await rejected(()=>store.save({metadata:{...metadata,provider:'EV'},data:dataset(1).data},password));
  return {saveMs,openMs,count:restored.metadata.count,unauthorized,crossAccount,quota,interrupted,retained,replaced,wrong,corruption,deleted,cleared,wrongSource};
 },{metadata,password,base});for(const [k,v] of Object.entries(result))if(!['saveMs','openMs','count'].includes(k))assert.equal(v,true,k);
 // Offline denial is enforced by the owner gate, not cached session identity.
 await page.evaluate(()=>{window.allowed=true;window.mount('owner-a');});await panel();await page.evaluate(()=>window.allowed=false);await page.locator('#saved-history-passphrase').fill(password);await page.locator('#saved-history-open').click();await page.waitForTimeout(500);assert.equal(await page.frameLocator('iframe').locator('#local-chart canvas').count(),0);
 assert.deepEqual(errors,[]);assert.deepEqual(uploads,[]);console.log('ENCRYPTED_SAVED_HISTORY_ACCEPTANCE',JSON.stringify({savedMetadataInspection:true,responsivePanel:true,browserReopen:true,reload:true,opaqueFrame:true,workspaceClose:true,actualChartRestore:true,largeSynthetic:result,uploads:uploads.length,offlineUnlockDenied:true}));
}finally{await context?.close().catch(()=>{});await rm(profile,{recursive:true,force:true});}
