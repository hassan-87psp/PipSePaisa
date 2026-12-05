const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync('user-app-core-v29.js','utf8');
test('preview is separate, authenticated, idempotent and keeps existing chart identity',()=>{
 const elements=[];
 function node(tag){const x={tag,children:[],style:{},dataset:{},attrs:{},textContent:'',append(...kids){this.children.push(...kids);},setAttribute(k,v){this.attrs[k]=v;},insertAdjacentElement(where,el){this.adjacent=el;elements.push(el);},click(){this.onclick?.();}};return x;}
 const oldNav=node('div'),oldPage=node('div'),widget=node('iframe');oldPage.append(widget);
 const calls=[],document={createElement:node,querySelector:()=>oldNav,getElementById:id=>id==='page-charts'?oldPage:elements.find(e=>e.id===id)||null};
 const context={document,currentUser:null,showPage:(...a)=>calls.push(a)};vm.createContext(context);
 const start=source.indexOf('  function pspInstallAdvancedChartsPreview(){'),end=source.indexOf('  function showPage(page, el) {',start);
 assert.ok(start>=0&&end>start);vm.runInContext(source.slice(start,end),context);
 context.pspInstallAdvancedChartsPreview();assert.equal(elements.length,0);
 context.currentUser={id:'test'};context.pspInstallAdvancedChartsPreview();context.pspInstallAdvancedChartsPreview();
 assert.equal(elements.length,2);assert.equal(oldNav.adjacent.dataset.page,'advancedcharts');assert.equal(oldPage.adjacent.id,'page-advancedcharts');assert.equal(oldPage.children[0],widget);
 oldNav.adjacent.click();assert.equal(calls[0][0],'advancedcharts');
 const card=oldPage.adjacent.children[0];assert.equal(card.children[0].id,'pspAdvancedLiveHost');assert.equal(card.children.length,1);
 assert.ok(!source.slice(start,end).includes('fetch('));
});

test('live preview is isolated and not loaded outside the separate tab',()=>{assert.match(source,/frame\.setAttribute\('sandbox','allow-scripts'\)/);assert.match(source,/pspSetAdvancedPreviewActive\(page==='advancedcharts'\)/);assert.match(source,/if\(!active\)\{host\.replaceChildren\(\);return;\}/);assert.match(source,/frame\.src='\/advanced-chart-preview\//);const html=fs.readFileSync('advanced-chart-preview/index.html','utf8');assert.match(html,/connect-src https:\/\/biquote\.io wss:\/\/biquote\.io/);assert.match(html,/Data: Biquote · Indicative quotes/);assert.doesNotMatch(html,/cloud drawing storage not enabled/);});

test('Advanced Charts direct link resolves through existing dashboard authentication',()=>{const html=fs.readFileSync('advancedcharts/index.html','utf8');assert.match(html,/content="0;url=\/dashboard\/\?page=advancedcharts"/);assert.match(html,/href="\/dashboard\/\?page=advancedcharts"/);assert.doesNotMatch(html,/iframe|supabase|access_token/i);});

test('advanced chart hides canvas logo but retains required visible TradingView attribution',()=>{const js=fs.readFileSync('advanced-chart-preview/preview.js','utf8'),html=fs.readFileSync('advanced-chart-preview/index.html','utf8');assert.match(js,/attributionLogo:false/);assert.match(html,/href="https:\/\/www\.tradingview\.com\/"/);assert.match(html,/Copyright \(с\) 2025 TradingView, Inc\./);});
