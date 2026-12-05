const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('user-app-core-v29.js','utf8');
test('navigation requires a server-confirmed owner session and removes stale entry',async()=>{
 let inserted=null;const oldNav={insertAdjacentElement(_pos,el){inserted=el;}};
 const node=()=>({dataset:{},style:{},setAttribute(){},append(){},remove(){inserted=null;}});
 const document={querySelector:s=>s.includes('advancedcharts')?inserted:oldNav,createElement:node};
 let answer=false;const context={document,currentUser:{id:'fixture'},sb:{rpc:async name=>{assert.equal(name,'psp_private_chart_access_v1');return {data:answer};}},location:{assign(){}},setTimeout:()=>1,clearTimeout(){}};
 const a=source.indexOf('  let pspOwnerNavEpoch='),b=source.indexOf('  function showPage(page, el) {',a);assert.ok(a>=0&&b>a);vm.runInNewContext(source.slice(a,b),context);
 await context.pspInstallAdvancedChartsPreview();assert.equal(inserted,null);answer=true;await context.pspInstallAdvancedChartsPreview();assert.equal(inserted.dataset.page,'advancedcharts');
 answer=false;await context.pspInstallAdvancedChartsPreview();assert.equal(inserted,null);
});
test('both direct routes have no publicly embedded premium chart, shell requires authorization and opaque iframe',()=>{
 const html=fs.readFileSync('advancedcharts/index.html','utf8'),legacy=fs.readFileSync('advanced-chart-preview/index.html','utf8'),shell=fs.readFileSync('advancedcharts/owner-chart.mjs','utf8');
 assert.match(legacy,/url=\/advancedcharts\//);assert.doesNotMatch(legacy,/<script|<iframe/i);assert.doesNotMatch(html,/<iframe|biquote\.io|private-chart-preview/i);
 assert.match(html,/id="owner-workspace" hidden/);assert.match(shell,/\/api\/private-chart/);assert.match(shell,/frame\.setAttribute\('sandbox','allow-scripts allow-popups'\)/);assert.doesNotMatch(shell,/allow-same-origin/);assert.match(shell,/frame\.srcdoc=payload\.html/);assert.match(shell,/call\('check'/);
});
