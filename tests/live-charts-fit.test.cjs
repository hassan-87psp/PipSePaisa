const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const core=fs.readFileSync('user-app-core-v29.js','utf8');
const css=fs.readFileSync('psp-performance-v220.css','utf8');
const start=core.indexOf('  // ============ TRADINGVIEW CHART ============');
const end=core.indexOf('  // ============ SMART ZONE ANALYSIS',start);
const source=core.slice(start,end);
test('chart workspace hides analysis and removes fixed height',()=>{
  assert.match(css,/#page-charts #analyzePromptSection\{display:none!important\}/);
  assert.match(css,/#page-charts #analysisResultSection,/);
  assert.match(css,/height:var\(--psp-chart-height,calc\(100dvh - 120px\)\)!important/);
  assert.match(css,/content-visibility:visible!important/);
});
test('fit accounts for viewport, actual chart top, content padding and mobile nav',()=>{
  let height, active=true, navVisible=false;
  const container={getBoundingClientRect:()=>({top:95}),style:{setProperty:(k,v)=>{assert.equal(k,'--psp-chart-height');height=v;}}};
  const page={classList:{contains:()=>active},closest:()=>({})};
  const nav={getClientRects:()=>navVisible?[{}]:[],getBoundingClientRect:()=>({top:740,height:60})};
  const context={document:{getElementById:id=>({'tradingview-chart':container,'page-charts':page,userBottomNav:nav}[id])},window:{innerHeight:900},getComputedStyle:()=>({paddingBottom:'12px'})};
  vm.runInNewContext(source+'\npspFitLiveChart();',context);
  assert.equal(height,'790px');
  context.window.innerHeight=800;navVisible=true;vm.runInNewContext('pspFitLiveChart()',context);
  assert.equal(height,'630px');
  active=false;context.window.innerHeight=700;vm.runInNewContext('pspFitLiveChart()',context);
  assert.equal(height,'630px');
});
test('chart preserves mounted iframe and supports explicit recovery without stale initializations',()=>{
  assert.match(source,/force!==true&&pspChartKey===key&&container.querySelector\('iframe'\)\)return/);
  assert.match(source,/generation!==pspChartGeneration\|\|!innerDiv.isConnected/);
  assert.match(source,/refresh.addEventListener\('click',\(\)=>loadChart\(true\)\)/);
  assert.match(source,/tradingViewLibraryPromise=null;throw error/);
  assert.match(source,/setTimeout\(fail,20000\)/);
  assert.match(source,/const interval='1'/);
  assert.match(source,/hide_side_toolbar:false/);
  assert.match(source,/allow_symbol_change:true/);
});
