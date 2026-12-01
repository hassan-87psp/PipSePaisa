'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
const enterprise=read('admin-ea-indicator-enterprise-v374.js');
const base=read('admin-ea-indicator-v238.js');
const css=read('admin-ea-indicator-compact-v375.css');

function cardFor(overrides={}){
 const a=enterprise.indexOf('function card(r){'),b=enterprise.indexOf('function emptyText(){',a);
 assert.ok(a>0&&b>a,'the visible application card must exist');
 const c={escape:s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x])),
  issuedStatuses:new Set(['ready','downloaded']),isExpired:()=>false,
  statusClass:()=> 'pending',timeLabel:()=> '1h ago',remainingText:()=> '30d'};
 vm.createContext(c);
 vm.runInContext(enterprise.slice(a,b),c);
 const row={id:'request1',user_id:'u1',profiles:{full_name:'Student'},
  broker:'DPrime',trading_account_id:'123456',status:'pending',_platform:'MT5',
  ea_indicator_products:{title:'P+ Matrix PRO'},deposit_proof_path:'u1/proof.jpg',...overrides};
 return vm.runInContext('card('+JSON.stringify(row)+')',c);
}
test('Pending application exposes Deposit Proof outside the Review & Issue modal',()=>{
 const html=cardFor();
 assert.match(html,/data-e374-proof="request1"/);
 assert.match(html,/data-e374-kind="deposit"/);
 assert.match(html,/>📎 View Deposit Proof</);
 assert.match(html,/data-e374-request="request1"/);
 assert.ok(html.indexOf('View Deposit Proof')<html.indexOf('Review & Issue'));
});
test('A missing deposit proof is not represented as verified or clickable',()=>{
 const html=cardFor({deposit_proof_path:null});
 assert.doesNotMatch(html,/data-e374-kind="deposit"/);
 assert.match(html,/Deposit proof not uploaded/);
});
test('Paid request can show payment proof separately without conflating it with deposit proof',()=>{
 const html=cardFor({payment_proof_path:'u1/payment.jpg'});
 assert.match(html,/data-e374-kind="payment"/);
 assert.match(html,/View Payment Proof/);
 assert.match(html,/data-e374-kind="deposit"/);
});
test('Proof click delegates to existing secure read-only storage API, not issuance',()=>{
 assert.match(enterprise,/event\.target\.closest\('\[data-e374-proof\]'\)/);
 assert.match(enterprise,/api\.proof\(proof\.dataset\.e374Proof,proof\.dataset\.e374Kind/);
 const from=enterprise.indexOf("const proof=event.target.closest('[data-e374-proof]')");
 const to=enterprise.indexOf("const open=event.target.closest('[data-e374-request]')",from);
 const handler=enterprise.slice(from,to);
 assert.doesNotMatch(handler,/api\.(?:approve|reject|deliver|save|update)\s*\(/i);
 assert.match(handler,/return;/);
});
test('Private receipt is signed for three minutes, popup opens before awaiting signature',()=>{
 const a=base.indexOf('async function proof(id,kind){'),b=base.indexOf('function requestForm(',a);
 assert.ok(a>0&&b>a);
 const src=base.slice(a,b);
 assert.match(src,/storage\.from\('ea-indicator-proofs'\)\.createSignedUrl\(path,180\)/);
 assert.ok(src.indexOf("window.open('about:blank','_blank')")<src.indexOf('await c.storage'));
 assert.match(src,/preview\.location\.replace\(result\.data\.signedUrl\)/);
 assert.match(src,/preview\.opener=null/);
});
test('Proof action keeps compact layout and accessible focus',()=>{
 assert.match(css,/\.eaiV374-proofBtn/);
 assert.match(css,/\.eaiV374-proofs/);
 assert.match(css,/\.eaiV374-proofBtn:focus-visible/);
 assert.match(css,/@media\(max-width:580px\)/);
});

test('Application card prominently labels submitted broker, account, and reported deposit',()=>{
 const html=cardFor({deposit_amount:500,user_note:'Please review <script>'});
 assert.match(html,/<span>Broker<\/span><strong class="eaiV374-brokerName">DPrime<\/strong>/);
 assert.match(html,/Trading account · MT5/);
 assert.match(html,/Reported deposit/);assert.match(html,/USD 500\.00/);
 assert.match(html,/Student remarks/);assert.match(html,/Please review &lt;script&gt;/);
 assert.doesNotMatch(html,/<script>/);
});
test('Legacy Other and missing broker values are disclosed without guessing',()=>{
 assert.match(cardFor({broker:'Other'}),/Other — name not provided/);
 assert.match(cardFor({broker:null,deposit_amount:null}),/Not provided/);
});

test('Custom broker is mandatory and saved as its actual name, not Other',()=>{
 const user=read('ea-indicator-user-v215.js');
 const start=user.indexOf('function wizardBroker(strict)'),end=user.indexOf('function verifiedFunding(){',start);
 const make=(broker,custom)=>{const c={d:id=>id==='eaiPBroker'?{value:broker}:{value:custom,focus(){}}};vm.createContext(c);vm.runInContext(user.slice(start,end),c);return ()=>vm.runInContext('wizardBroker(true)',c)};
 assert.equal(make('DPrime','')(),'DPrime');assert.equal(make('Other',' Example Markets ')(),'Example Markets');
 assert.throws(make('Other',''));assert.throws(make('Other','Other'));assert.throws(make('Other','DPrime'));
 assert.match(user,/broker:wizardBroker\(true\)/);assert.match(user,/broker:brokerName/);
});

test('New file request is available exactly 48 hours before expiry and after expiry',()=>{const user=read('ea-indicator-user-v215.js');const from=user.indexOf('function renewalEligible('),to=user.indexOf('function renewalButton(',from);const c={Date};vm.createContext(c);vm.runInContext(user.slice(from,to),c);const expiry='2026-12-03T00:00:00Z',t=Date.parse(expiry);for(const [status,offset,expected] of [['ready',48*3600000,true],['downloaded',48*3600000+1,false],['ready',0,true],['ready',-1,true],['pending',0,false]]){c.row={status,license_expires_at:expiry};c.at=t-offset;assert.equal(vm.runInContext('renewalEligible(row,at)',c),expected)}assert.match(user,/ea_indicator_renewal_requests'\).insert/);});
test('Renewal is visible in the admin queue without overwriting the issued license',()=>{const html=cardFor({status:'downloaded',ea_indicator_renewal_requests:[{status:'pending'}]});assert.match(html,/New File Requested/);assert.match(html,/Review &amp; Renew|Review & Renew/);assert.match(html,/Renewal pending/);});

test('Fresh sufficient indicator approval wins over an older insufficient general verification',()=>{
 const src=read('admin-ea-indicator-v238.js');
 const a=src.indexOf('function norm(v)'),b=src.indexOf('function pendingCount()',a);
 const now=Date.now(),future=new Date(now+30*86400000).toISOString(),reviewed=new Date(now-1000).toISOString();
 const baseRow={user_id:'u1',broker:'dprime',trading_account_id:'60031018',submission_status:'approved',approved_expires_at:future};
 const old={...baseRow,available_deposit:300},fresh={...baseRow,available_deposit:500,reviewed_at:reviewed};
 const r={user_id:'u1',product_id:'p1',broker:'DPrime',trading_account_id:'60031018',deposit_amount:500};
 const c={state:{products:[{id:'p1',requirements:{min_deposit_usd:500}}],verifications:[old,fresh]},r};vm.createContext(c);vm.runInContext(src.slice(a,b),c);
 const verify=()=>vm.runInContext('verificationFor(r)',c);
 assert.equal(verify().state,'ok');assert.equal(verify().row.available_deposit,500);
 c.state.verifications=[fresh,old];assert.equal(verify().row.available_deposit,500);
 c.state.verifications=[old];assert.equal(verify().state,'funding');
 c.state.verifications=[old,{...fresh,trading_account_id:'999999'}];assert.equal(verify().state,'funding');
 c.state.verifications=[old,{...fresh,approved_expires_at:new Date(now-1).toISOString()}];assert.equal(verify().state,'funding');
 c.state.verifications=[old,fresh];r.ea_indicator_renewal_requests=[{status:'pending',created_at:new Date(now-500).toISOString()}];assert.equal(verify().state,'pending');
 r.ea_indicator_renewal_requests[0].created_at=new Date(now-2000).toISOString();assert.equal(verify().state,'ok');
});

test('Admin renewal queue detects new and resolved requests and bypasses cache on refresh',()=>{
 const core=read('admin-ea-indicator-v238.js');const enterprise=read('admin-ea-indicator-enterprise-v374.js');
 const a=core.indexOf('function pendingRenewalKey('),b=core.indexOf('let renewalPollBusy=',a);const ctx={};vm.createContext(ctx);vm.runInContext(core.slice(a,b),ctx);
 ctx.rows=[{id:'renewal-b',status:'pending'},{id:'renewal-a',status:'pending'},{id:'old',status:'fulfilled'}];
 assert.equal(vm.runInContext('pendingRenewalKey(rows)',ctx),'renewal-a|renewal-b');ctx.rows[0].status='fulfilled';assert.equal(vm.runInContext('pendingRenewalKey(rows)',ctx),'renewal-a');
 assert.match(core,/window\.setInterval\(refreshRenewalQueue,30000\)/);assert.match(core,/await window\.PSPEAIAdmin\.load\(true\)/);assert.match(enterprise,/return api\.load\(true\)/);
 const i=enterprise.indexOf('function statusMatch('),j=enterprise.indexOf('function setOptions(',i);const c={issuedStatuses:new Set(['ready','downloaded']),isExpired:()=>true,r:{status:'downloaded',ea_indicator_renewal_requests:[{status:'pending'}]}};vm.createContext(c);vm.runInContext(enterprise.slice(i,j),c);assert.equal(vm.runInContext("statusMatch(r,'new')",c),true);assert.equal(vm.runInContext("statusMatch(r,'expired')",c),false);
});
