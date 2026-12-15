const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('user-app-core-v29.js','utf8');
test('navigation requires a server-confirmed owner session and removes stale entry',async()=>{
 let inserted=null;const oldNav={insertAdjacentElement(_pos,el){inserted=el;}};
 const node=()=>({dataset:{},style:{},setAttribute(){},append(){},remove(){inserted=null;}});
 const document={querySelector:s=>s.includes('advancedcharts')?inserted:oldNav,createElement:node,getElementById:()=>null,addEventListener(){},body:{classList:{remove(){}}}};
 let answer=false;const context={document,window:{addEventListener(){}},currentUser:{id:'fixture'},sb:{rpc:async name=>{assert.equal(name,'psp_private_chart_access_v1');return {data:answer};}},location:{assign(){}},setTimeout:()=>1,clearTimeout(){}};
 const a=source.indexOf('  let pspOwnerNavEpoch='),b=source.indexOf('  function showPage(page, el) {',a);assert.ok(a>=0&&b>a);vm.runInNewContext(source.slice(a,b),context);
 await context.pspInstallAdvancedChartsPreview();assert.equal(inserted,null);answer=true;await context.pspInstallAdvancedChartsPreview();assert.equal(inserted.dataset.page,'advancedcharts');
 const authorizedNav=inserted;await context.pspInstallAdvancedChartsPreview();assert.equal(inserted,authorizedNav,'successful revalidation preserves navigation');
 answer=false;await context.pspInstallAdvancedChartsPreview();assert.equal(inserted,null);
});
test('both direct routes have no publicly embedded premium chart, shell requires authorization and opaque iframe',()=>{
 const html=fs.readFileSync('advancedcharts/index.html','utf8'),legacy=fs.readFileSync('advanced-chart-preview/index.html','utf8'),shell=fs.readFileSync('advancedcharts/owner-chart.mjs','utf8');
 assert.match(legacy,/url=\/advancedcharts\//);assert.doesNotMatch(legacy,/<script|<iframe/i);assert.doesNotMatch(html,/<iframe|biquote\.io|private-chart-preview/i);
 assert.match(html,/id="owner-workspace" hidden/);assert.match(shell,/\/api\/private-chart/);assert.match(shell,/frame\.setAttribute\('sandbox','allow-scripts allow-popups'\)/);assert.doesNotMatch(shell,/allow-same-origin/);assert.match(shell,/frame\.srcdoc=payload\.html/);assert.match(shell,/call\('check'/);
});

test('embedded workspace mounts once and preserves iframe during resize and fullscreen fallback; revocation destroys it',async()=>{
 function element(tag){return {tag,children:[],attributes:{},classList:{set:new Set(),toggle(k,b){if(b)this.set.add(k);else this.set.delete(k)},remove(...ks){ks.forEach(k=>this.set.delete(k))},contains(k){return this.set.has(k)}},append(...els){for(const e of els){e.parent=this;this.children.push(e)}},querySelector(q){return this.children.find(e=>q==='iframe'?e.tag==='iframe':q.startsWith('[')&&Object.hasOwn(e.attributes,q.slice(1,-1)))||this.children.map(e=>e.querySelector(q)).find(Boolean)||null},setAttribute(k,v){this.attributes[k]=v},contains(e){return e===this||this.children.some(c=>c.contains(e))},remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this)}}}
 const body=element('body'),content=element('div');body.append(content);let count=0;
 const document={body,fullscreenElement:null,getElementById(id){return id==='content'?content:content.children.find(e=>e.id===id)||null},createElement(tag){if(tag==='iframe')count++;return element(tag)},querySelector(){return null},addEventListener(){},exitFullscreen(){this.fullscreenElement=null;return Promise.resolve()}};
 const context={document,window:{addEventListener(){}},location:{origin:'https://pipsepaisa.com'},currentUser:{id:'fixture'},showPage(){}};
 const a=source.indexOf('  let pspOwnerNavEpoch='),b=source.indexOf('  async function pspInstallAdvancedChartsPreview()',a);vm.createContext(context);vm.runInContext(source.slice(a,b),context);
 assert.equal(context.pspEnsureEmbeddedChart(),null);
 vm.runInContext("pspChartOwner='fixture'",context);const page=context.pspEnsureEmbeddedChart();page.classList.toggle('active',true);const frame=page.querySelector('iframe');assert.equal(frame.src,'/advancedcharts/?embedded=1');
 context.pspChartSetMode('expanded');assert.ok(body.classList.contains('psp-chart-expanded'));assert.equal(context.pspEnsureEmbeddedChart().querySelector('iframe'),frame);
 context.pspChartSetMode('normal');assert.ok(!body.classList.contains('psp-chart-expanded'));await context.pspChartToggleFullscreen();assert.ok(body.classList.contains('psp-chart-fullscreen-fallback'));await context.pspChartToggleFullscreen();assert.ok(!body.classList.contains('psp-chart-fullscreen-fallback'));assert.equal(count,1);
 context.pspChartDispose();assert.equal(document.getElementById('page-advancedcharts'),null);assert.equal(context.pspEnsureEmbeddedChart(),null);
});
