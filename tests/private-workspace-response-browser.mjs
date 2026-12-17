// Regression for the bounded protected workspace contract. Controlled authentication and responses only.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {openWorkspace} from './workspace-evidence-fixture.mjs';
const {chromium}=await import(process.env.FIXTURE_PLAYWRIGHT||'playwright');
const {renderWorkspace}=await import(pathToFileURL(path.join(path.resolve(process.env.BACKEND_ROOT||'backend-candidate'),'api/private-chart.mjs')));
const browser=await chromium.launch({headless:true,...(process.env.FIXTURE_CHROMIUM?{executablePath:process.env.FIXTURE_CHROMIUM}:{})});
// Match the production validator's deliberately bounded 900k contract.
const LIMIT=900000,size=renderWorkspace('https://www.pipsepaisa.com','fixture-size-nonce-000000').length;
assert.ok(size<=LIMIT-10000,'renderer must keep at least 10,000 characters of headroom: '+size);
const pad=(html,length)=>html+'<!--'+'x'.repeat(length-html.length-7)+'-->';
const open=respond=>openWorkspace(browser,{renderWorkspace,viewport:{width:1440,height:900},respond});
async function rejected(name,respond,message){const x=await open(respond);try{await x.page.locator('#access-state').filter({hasText:message}).waitFor({timeout:15000});assert.equal(await x.page.locator('#private-chart-host iframe').count(),0);assert.equal(await x.page.locator('#owner-workspace').isVisible(),false);assert.deepEqual(x.errors,[]);console.log('PASS rejected',name);}finally{await x.context.close();}}
try{
 const large=await open(({html})=>({status:200,json:{html:pad(html,LIMIT)}}));
 try{await large.ready(1);assert.match(await large.pane(1).locator('#history-status').getAttribute('data-first')||'',/\d/);assert.ok(await large.body(1).evaluate(()=>window.fixtureChart.displayedRows().length)>0);console.log('PASS accepted largest valid workspace response with historical readiness');}finally{await large.context.close();}
 const invalid='Invalid protected workspace response.';
 await rejected('oversized',({html})=>({status:200,json:{html:pad(html,LIMIT+1)}}),invalid);
 await rejected('wrong nonce',({html,nonce})=>({status:200,json:{html:html.replaceAll(nonce,'00000000-0000-4000-8000-000000000000')}}),invalid);
 await rejected('nonce present outside its meta tag',({html,nonce})=>({status:200,json:{html:html.replace('name="psp-drawing-nonce"','name="psp-other"')+'<!--'+nonce+'-->'}}),invalid);
 await rejected('missing document',()=>({status:200,json:{allowed:true}}),invalid);
 await rejected('non-string document',({html})=>({status:200,json:{html:[html]}}),invalid);
 await rejected('forbidden account',()=>({status:403,json:{error:'Access denied'}}),'Access denied. This workspace is private.');
 await rejected('expired session',()=>({status:401,json:{error:'Sign in required'}}),'Access denied. This workspace is private.');
 // A bad secondary response must never replace or close the authorized primary pane.
 for(const [name,respond] of [['wrong nonce',({html,nonce})=>({status:200,json:{html:html.replaceAll(nonce,'11111111-1111-4111-8111-111111111111')}})],['oversized',({html})=>({status:200,json:{html:pad(html,LIMIT+1)}})]]){
  const x=await open(v=>v.request>1?respond(v):null);try{await x.ready(1);await x.page.locator('#workspace-grid').selectOption('2');await x.page.locator('#workspace-grid-status').filter({hasText:'primary chart retained'}).waitFor({state:'attached',timeout:15000});assert.equal(await x.page.locator('#private-chart-host iframe').count(),1);assert.ok(await x.body(1).evaluate(()=>window.fixtureChart.displayedRows().length)>0);console.log('PASS secondary pane rejected',name);}finally{await x.context.close();}}
 const quad=await open(null);try{await quad.ready(1);await quad.page.locator('#workspace-grid').selectOption('4');for(const i of [2,3,4])await quad.ready(i);assert.equal(quad.stats.workspace,4);assert.deepEqual(quad.errors,[]);console.log('PASS primary and three secondary panes reach historical readiness with separate nonces');}finally{await quad.context.close();}
}finally{await browser.close();}
