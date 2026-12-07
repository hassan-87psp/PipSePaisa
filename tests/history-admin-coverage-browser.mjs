import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from 'playwright';
const html=await fs.readFile('admin-panel.html','utf8');
assert.ok(html.includes('/admin-history-coverage-v1.js?v=1')&&html.includes('id="psp-history-nav"')&&html.includes('id="page-historycoverage"'));
const browser=await chromium.launch({headless:true});
try{
const p=await browser.newPage();
await p.setContent('<button id="psp-history-nav" hidden>Historical</button><div id="page-dashboard" class="active"></div><div id="page-historycoverage"><button data-refresh disabled>Refresh</button><p data-status></p><div data-metrics></div><table><tbody></tbody></table><div data-extra></div></div>');
await p.evaluate(()=>{window.allowed=false;window.calls=[];window.snapshot={scope:'legacy-private-archives',total:12345,gold:678,observed_today:55,ok_series:63,enabled_series:63,coverage:[{symbol:'XAUUSD',interval_key:'1m',candles:678,upstream_sources:['<img src=x onerror=alert(1)>'],rights_state:'legacy-unverified'}],recovery:{state:'not-activated'},imports:{state:'not-activated'}};window.adminSb={auth:{onAuthStateChange(cb){window.authCallback=cb;}},async rpc(name){window.calls.push(name);return name==='psp_private_chart_access_v1'?{data:window.allowed}:window.unavailable?{error:true}:{data:window.snapshot};}};window.showPage=()=>document.querySelector('#page-historycoverage').classList.add('active');});
await p.addScriptTag({path:'admin-history-coverage-v1.js'});
await p.waitForFunction(()=>window.calls.length>0);
assert.equal(await p.locator('#psp-history-nav').isVisible(),false);
assert.ok(!(await p.evaluate(()=>window.calls)).includes('psp_history_coverage_v1'));
await p.evaluate(()=>{window.allowed=true;window.dispatchEvent(new Event('psp-admin-auth-ready'));});
await p.locator('#psp-history-nav').waitFor({state:'visible'});await p.locator('#psp-history-nav').click();
await p.waitForFunction(()=>document.querySelector('[data-metrics]').textContent.includes('12,345'));
assert.ok((await p.locator('tbody').textContent()).includes('678'));
assert.equal(await p.locator('tbody img').count(),0);
assert.ok((await p.locator('[data-extra]').textContent()).includes('not-activated'));
await p.evaluate(()=>{window.unavailable=true;});await p.locator('[data-refresh]').click();
await p.waitForFunction(()=>document.querySelector('[data-status]').textContent.includes('No counts assumed'));
assert.equal(await p.locator('tbody tr').count(),0);
await p.evaluate(()=>{window.unavailable=false;});await p.locator('[data-refresh]').click();await p.waitForFunction(()=>document.querySelector('tbody').children.length===1);
await p.evaluate(()=>window.authCallback('SIGNED_OUT'));
await p.waitForFunction(()=>document.querySelector('#psp-history-nav').hidden);
assert.equal(await p.locator('tbody tr').count(),0);assert.equal(await p.locator('[data-metrics] > div').count(),0);
console.log('PASS owner-only navigation, real payload rendering, escaped content, unavailable service and sign-out clearance (controlled RPC fixture, not production).');
}finally{await browser.close();}
