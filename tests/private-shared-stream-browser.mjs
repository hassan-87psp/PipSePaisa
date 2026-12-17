// Four charts, one provider connection: the real shell, real charts and a controlled provider double.
import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {openWorkspace} from './workspace-evidence-fixture.mjs';
const {chromium}=await import(process.env.FIXTURE_PLAYWRIGHT||'playwright'),backend=process.env.BACKEND_ROOT||'backend-candidate';
const {renderWorkspace}=await import(pathToFileURL(path.resolve(backend,'api/private-chart.mjs')));
const browser=await chromium.launch({headless:true,...(process.env.FIXTURE_CHROMIUM?{executablePath:process.env.FIXTURE_CHROMIUM}:{})});
try{
 const w=await openWorkspace(browser,{frontendRoot:'.',renderWorkspace,viewport:{width:1600,height:900},theme:'dark'}),page=w.page;await w.ready(1);
 const running=async()=>{const n=[];for(let i=1;i<=4;i++)n.push(await w.body(i).evaluate(()=>(window.fixtureHubs||[]).filter(h=>h.running).length));return n;};
 await page.locator('#workspace-grid').selectOption('4');for(let i=1;i<=4;i++)await w.ready(i);
 const send=mid=>w.body(1).evaluate((_,mid)=>{for(const h of window.fixtureHubs)h.emit('ReceiveTick',{symbol:'XAUUSD',bid:mid-.05,ask:mid+.05,timestamp:new Date().toISOString(),marketState:'open',stale:false});},mid);
 const close=i=>w.body(i).evaluate(()=>window.fixtureChart.displayedRows().at(-1).close),all=async(mid,label)=>{for(let t=0;t<120;t++){await send(mid);const v=await Promise.all([1,2,3,4].map(close));if(v.every(x=>Math.abs(x-mid)<1e-6))return;await page.waitForTimeout(50);}assert.fail(label+' '+JSON.stringify(await Promise.all([1,2,3,4].map(close))));};
 await all(3691.25,'a tick reaches all four charts');assert.deepEqual(await running(),[1,0,0,0],'only the first chart is connected');
 const subs=await w.body(1).evaluate(()=>window.fixtureHubs.find(h=>h.running).calls.filter(c=>c[0]==='Subscribe'&&c[1].includes('XAUUSD')).length);assert.equal(subs,1);
 // Each chart keeps its own timeframe on the same connection.
 for(const [i,r] of [[2,'5'],[3,'60'],[4,'45']]){await w.body(i).evaluate((_,r)=>{const s=document.getElementById('resolution');s.value=r;s.dispatchEvent(new Event('change'));},r);await w.pane(i).locator('#displayed-timeframe[data-displayed-resolution="'+r+'"]').waitFor({state:'attached',timeout:20000});}
 await all(3692.75,'different timeframes still follow every tick');assert.deepEqual(await running(),[1,0,0,0]);
 // A provider drop heals once, for everyone.
 await w.body(1).evaluate(()=>window.fixtureHubs.find(h=>h.running).stop());await page.waitForFunction(()=>true);let healed=null;for(let t=0;t<200;t++){healed=await running();if(healed[0]===1)break;await page.waitForTimeout(100);}assert.equal(healed[0],1,'reconnected');await all(3693.5,'all charts are live again');
 const after=await running();assert.equal(after.reduce((a,b)=>a+b),1,'still one connection '+after);
 await page.locator('#workspace-grid').selectOption('1');await page.waitForTimeout(300);assert.equal(await w.body(1).evaluate(()=>window.fixtureHubs.filter(h=>h.running).length),1);assert.deepEqual(w.errors,[]);await w.context.close();
 console.log('PASS four charts share one provider connection, keep their own timeframes and recover together');
}finally{await browser.close();}
