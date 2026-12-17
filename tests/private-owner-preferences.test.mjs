import test from 'node:test';import assert from 'node:assert/strict';import {createOwnerPreferences,validatePreferences} from '../advancedcharts/owner-preferences.mjs';
test('owner-scoped preference storage is bounded and strips unapproved fields',()=>{const map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};let live=true;const a=createOwnerPreferences({storage,owner:'owner-a',isCurrent:()=>live}),b=createOwnerPreferences({storage,owner:'owner-b',isCurrent:()=>true});const saved=a.save({theme:'dark',favoriteTools:['rectangle','rectangle','unsupported'],favoriteSymbols:['XAUUSD','bad symbol'],watchlists:[{id:'list-1',name:'Metals',symbols:['XAUUSD','XAGUSD']}],token:'secret',source:'private script',candles:[1,2]});assert.deepEqual(saved.favoriteTools,['rectangle']);assert.deepEqual(saved.favoriteSymbols,['XAUUSD']);assert.equal(saved.token,undefined);assert.equal(saved.source,undefined);assert.equal(saved.candles,undefined);assert.equal(a.load().theme,'dark');assert.equal(b.load().theme,'dark','a new owner starts with the dark look');assert.equal(b.save({theme:'light'}).theme,'light');assert.equal(b.load().theme,'light','a chosen light look is kept');live=false;assert.throws(()=>a.save({theme:'light'}),/session/);assert.throws(()=>a.load(),/session/);});
test('layout settings, indicator state and range accepted; invalid identity stripped',()=>{const good={id:'one',name:'Gold',symbol:'XAUUSD',resolution:'60',chartType:'candles',theme:'dark',settings:{margin:100,mode:1},indicators:[{kind:'RSI',length:14,color:'#2962ff',width:3,visible:false,source:'not allowed'}],range:{from:1704067200,to:1704153600}};const p=validatePreferences({layouts:[good,{...good,id:'two',symbol:'<bad>'}],activeLayout:'one'});assert.equal(p.layouts.length,1);assert.equal(p.layouts[0].settings.margin,40);assert.equal(p.layouts[0].indicators[0].source,undefined);assert.equal(p.layouts[0].indicators[0].visible,false);assert.equal(p.activeLayout,'one');});

import {validateDrawings} from '../advancedcharts/owner-drawing-store.mjs';
test('new Fibonacci and pitchfork tools round-trip with exact validated anchors and owner favorites',()=>{const p={time:1000,price:2000},q={time:2000,price:2020},r={time:3000,price:2010};const rows=[{id:'f1',kind:'fib-time-zones',points:[p,q],color:'#2962ff'},{id:'f2',kind:'fib-fan',points:[p,q],color:'#2962ff'},{id:'f3',kind:'pitchfork',points:[p,q,r],color:'#2962ff'}];assert.deepEqual(validateDrawings(rows),rows);assert.throws(()=>validateDrawings([{...rows[2],points:[p,q]}]),/anchors/);assert.throws(()=>validateDrawings([{...rows[0],points:[p,{...q,price:NaN}]}]),/point/);assert.deepEqual(validatePreferences({favoriteTools:rows.map(x=>x.kind)}).favoriteTools,rows.map(x=>x.kind));});

test('line and channel tools preserve exact anchors and favorites',()=>{const p={time:1000,price:2000},q={time:2000,price:2020},r={time:3000,price:2010};const rows=[{id:'l1',kind:'info-line',points:[p,q],color:'#2962ff'},{id:'l2',kind:'trend-angle',points:[p,q],color:'#2962ff'},{id:'l3',kind:'disjoint-channel',points:[p,q,r],color:'#2962ff'},{id:'l4',kind:'flat-channel',points:[p,q,r],color:'#2962ff'}];assert.deepEqual(validateDrawings(rows),rows);assert.throws(()=>validateDrawings([{...rows[2],points:[p,q]}]),/anchors/);assert.deepEqual(validatePreferences({favoriteTools:rows.map(x=>x.kind)}).favoriteTools,rows.map(x=>x.kind));});

test('regression trend stores only two valid range anchors',()=>{const row={id:'r1',kind:'regression-trend',points:[{time:1000,price:2000},{time:2000,price:2020}],color:'#2962ff'};assert.deepEqual(validateDrawings([row]),[row]);assert.throws(()=>validateDrawings([{...row,points:[row.points[0]]}]),/anchors/);assert.deepEqual(validatePreferences({favoriteTools:['regression-trend']}).favoriteTools,['regression-trend']);});

test('seven Fibonacci drawing kinds retain exact bounded anchors and favorites',()=>{const defs={"fib-channel":3,"fib-circles":2,"fib-spiral":2,"fib-arcs":2,"fib-wedge":3,"fib-trend-time":3,"fib-pitchfan":3},points=[{time:1000,price:2000},{time:2000,price:2020},{time:3000,price:2010}];const rows=Object.entries(defs).map(([kind,n],i)=>({id:'fib-'+i,kind,points:points.slice(0,n),color:'#2962ff'}));assert.deepEqual(validateDrawings(rows),rows);for(const row of rows)assert.throws(()=>validateDrawings([{...row,points:row.points.slice(1)}]),/anchors/);assert.deepEqual(validatePreferences({favoriteTools:rows.map(x=>x.kind)}).favoriteTools,rows.map(x=>x.kind));});

test('Gann and Schiff anchors and favorites are strictly bounded and preserved',()=>{const defs={"gann-box":2,"gann-fan":2,"schiff-pitchfork":3,"modified-schiff":3},points=[{time:1000,price:2000},{time:2000,price:2020},{time:3000,price:2010}],rows=Object.entries(defs).map(([kind,n],i)=>({id:'gann-'+i,kind,points:points.slice(0,n),color:'#2962ff'}));assert.deepEqual(validateDrawings(rows),rows);for(const row of rows)assert.throws(()=>validateDrawings([{...row,points:row.points.slice(1)}]),/anchors/);assert.deepEqual(validatePreferences({favoriteTools:rows.map(x=>x.kind)}).favoriteTools,rows.map(x=>x.kind));});

test('Gann square and inside pitchfork use strict anchor counts',()=>{const points=[{time:1000,price:2000},{time:2000,price:2020},{time:3000,price:2010}],rows=[{id:'square',kind:'gann-square',points:points.slice(0,2),color:'#2962ff'},{id:'inside',kind:'inside-pitchfork',points,color:'#2962ff'}];assert.deepEqual(validateDrawings(rows),rows);for(const row of rows)assert.throws(()=>validateDrawings([{...row,points:row.points.slice(1)}]),/anchors/);assert.deepEqual(validatePreferences({favoriteTools:rows.map(x=>x.kind)}).favoriteTools,rows.map(x=>x.kind));});

test('fixed Gann square persists exact calibrated endpoints and favorites',()=>{const row={id:'fixed-square',kind:'gann-fixed-square',points:[{time:100000,price:2000},{time:143200,price:2001.44}],color:'#2962ff'};assert.deepEqual(validateDrawings([row]),[row]);assert.throws(()=>validateDrawings([{...row,points:row.points.slice(1)}]),/anchors/);assert.deepEqual(validatePreferences({favoriteTools:[row.kind]}).favoriteTools,[row.kind]);});

test('wave and pattern tools preserve ordered manual anchors and favorites',()=>{const defs={"elliott-impulse":6,"elliott-correction":4,"elliott-triangle":6,"elliott-double":4,"elliott-triple":6,"xabcd-pattern":5,"abcd-pattern":4,"cypher-pattern":5,"head-shoulders":7,"three-drives":6},points=Array.from({length:7},(_,i)=>({time:1000+i*300,price:2000+(i%2?20:0)+i})),rows=Object.entries(defs).map(([kind,n],i)=>({id:'pattern-'+i,kind,points:points.slice(0,n),color:'#2962ff'}));assert.deepEqual(validateDrawings(rows),rows);for(const row of rows)assert.throws(()=>validateDrawings([{...row,points:row.points.slice(1)}]),/anchors/);assert.deepEqual(validatePreferences({favoriteTools:rows.map(x=>x.kind)}).favoriteTools,rows.map(x=>x.kind));});

test('arc and Bezier drawing tools retain exact bounded control points',()=>{const defs={"arc":3,"curve":3,"double-curve":4},points=Array.from({length:4},(_,i)=>({time:1000+i*300,price:2000+(i%2?20:0)+i})),rows=Object.entries(defs).map(([kind,n],i)=>({id:'curve-'+i,kind,points:points.slice(0,n),color:'#2962ff'}));assert.deepEqual(validateDrawings(rows),rows);for(const row of rows)assert.throws(()=>validateDrawings([{...row,points:row.points.slice(1)}]),/anchors/);assert.deepEqual(validatePreferences({favoriteTools:rows.map(x=>x.kind)}).favoriteTools,rows.map(x=>x.kind));});

test('variable drawings preserve bounded stroke and path anchors',()=>{const points=Array.from({length:128},(_,i)=>({time:1000+i*60,price:2000+i/10})),kinds=['brush','highlighter','polygon','polyline','path'],rows=kinds.map((kind,i)=>({id:'path-'+i,kind,points:points.slice(0,i+3),color:'#2962ff'}));assert.deepEqual(validateDrawings(rows),rows);for(const row of rows){assert.deepEqual(validateDrawings([{...row,points}])[0].points,points);assert.throws(()=>validateDrawings([{...row,points:[...points,points[0]]}]),/anchors/);assert.throws(()=>validateDrawings([{...row,points:points.slice(0,1)}]),/anchors/);}assert.throws(()=>validateDrawings([{...rows[2],points:points.slice(0,2)}]),/anchors/);assert.deepEqual(validatePreferences({favoriteTools:kinds}).favoriteTools,kinds);});

test('five chart annotations retain exact bounded anchor counts and favorites',()=>{const defs={"note":1,"anchored-text":2,"callout":2,"flag":1,"pin":1},points=[{time:1000,price:2000},{time:1300,price:2020}],rows=Object.entries(defs).map(([kind,n],i)=>({id:'annotation-'+i,kind,points:points.slice(0,n),color:'#2962ff'}));assert.deepEqual(validateDrawings(rows),rows);for(const row of rows){assert.throws(()=>validateDrawings([{...row,points:row.points.slice(1)}]),/anchors/);assert.throws(()=>validateDrawings([{...row,points:[...row.points,points[0]]}]),/anchors/);}assert.deepEqual(validatePreferences({favoriteTools:rows.map(x=>x.kind)}).favoriteTools,rows.map(x=>x.kind));});

test('scenario drawing storage preserves anchors without storing market candles',()=>{const defs={"bars-pattern":3,"ghost-projection":3,"forecast":2},points=[{time:1000,price:2000},{time:1300,price:2020},{time:2000,price:2030}],rows=Object.entries(defs).map(([kind,n],i)=>({id:'scenario-'+i,kind,points:points.slice(0,n),color:'#2962ff'}));assert.deepEqual(validateDrawings(rows),rows);for(const row of rows){assert.throws(()=>validateDrawings([{...row,points:row.points.slice(1)}]),/anchors/);assert.deepEqual(validateDrawings([{...row,candles:[{time:1000,close:2000}]}]),[row]);}assert.deepEqual(validatePreferences({favoriteTools:rows.map(x=>x.kind)}).favoriteTools,rows.map(x=>x.kind));});

test('timeframe visibility and safe tool defaults round trip without private note content',()=>{const row={id:'visibility-test',kind:'rectangle',points:[{time:1000,price:2000},{time:1300,price:2010}],color:'#2962ff',style:{visibleResolutions:['5','D','5','unknown']}};assert.deepEqual(validateDrawings([row])[0].style.visibleResolutions,['5','D']);assert.deepEqual(validateDrawings([{...row,style:{visibleResolutions:[]}}])[0].style.visibleResolutions,[]);const d=validatePreferences({drawingDefaults:{rectangle:{color:'#ff9800',style:{opacity:.5,borderWidth:3,text:'private note',hidden:true,locked:true}},unknown:{color:'#ffffff'}}}).drawingDefaults;assert.equal(d.rectangle.color,'#ff9800');assert.equal(d.rectangle.style.borderWidth,3);assert.equal(d.rectangle.style.opacity,.5);assert.equal(d.rectangle.style.text,undefined);assert.equal(d.rectangle.style.hidden,undefined);assert.equal(d.unknown,undefined);});

test('expanded OHLC indicators retain their validated private layout settings',()=>{const kinds=['Aroon','CMO','Vortex','TRIX'];const layout={id:'expanded',name:'OHLC',symbol:'XAUUSD',resolution:'60',chartType:'candles',theme:'dark',indicators:kinds.map(kind=>({kind,length:14,color:'#2962ff',width:2,visible:true}))};const result=validatePreferences({layouts:[layout]});assert.deepEqual(result.layouts[0].indicators,layout.indicators);});

test('Gold history bridge validates queries and keeps bearer credentials out of historical pages',async()=>{
 const {validateGoldHistoryQuery,requestGoldHistory}=await import('../advancedcharts/gold-history-bridge.mjs');
 const query={symbol:'XAUUSD',resolution:'5',before:Date.parse('2026-01-01T00:00:00Z'),limit:500};
 assert.deepEqual(validateGoldHistoryQuery(query),query);
 assert.throws(()=>validateGoldHistoryQuery({...query,limit:1001}),/Invalid/);
 assert.throws(()=>validateGoldHistoryQuery({...query,symbol:'BTCUSD'}),/Invalid/);
 assert.throws(()=>validateGoldHistoryQuery({...query,before:query.before+1}),/Invalid/);
 const client={auth:{getSession:async()=>({data:{session:{user:{id:'owner'},access_token:'fixture'}}})}};
 const page={symbol:'XAUUSD',provider:'histdata',priceBasis:'bid',resolution:'5',live:false,mode:'historical-only',bars:[],nextBefore:null};
 let current=true,calls=0;
 const opts={client,owner:'owner',isCurrent:()=>current,query,signal:new AbortController().signal,request:async(url,options)=>{calls++;assert.equal(url,'https://pipsepaisa-api.vercel.app/api/private-chart');assert.equal(options.headers.Authorization,'Bearer fixture');assert.deepEqual(JSON.parse(options.body),{mode:'gold-history',query});return new Response(JSON.stringify(page));}};
 assert.deepEqual(await requestGoldHistory(opts),page);
 await assert.rejects(requestGoldHistory({...opts,owner:'different'}),/Access denied/);
 current=false;await assert.rejects(requestGoldHistory(opts),/Session closed/);
 assert.equal(calls,1);
});


test('Gold historical viewer retains exactly 100k via bounded pages, renders 12k windows and distinguishes cap from exhausted source',async()=>{
 const {readFileSync}=await import('node:fs'),{runInNewContext}=await import('node:vm');
 const source=readFileSync(new URL('../advancedcharts/gold-history-view.js',import.meta.url),'utf8');
 const nodes=Object.fromEntries(['status','resolution','older','retry','chart'].map(id=>[id,{dataset:{},disabled:false,textContent:'',value:'60'}]));
 const nonce='fixture-history-nonce-123456',requests=[];let receive,visible,shown=[],range={from:30,to:80};
 const parent={postMessage:m=>requests.push(m)};
 const timeScale={getVisibleLogicalRange:()=>range,setVisibleLogicalRange:r=>{range=r;visible(r)},fitContent:()=>{},subscribeVisibleLogicalRangeChange:f=>{visible=f}};
 const window={parent,LightweightCharts:{},dispatchEvent(){},addEventListener:(type,f)=>{if(type==='message')receive=f}};
 runInNewContext(source,{window,parent,location:{hash:'#'+nonce,search:''},URLSearchParams,Event,document:{body:{dataset:{}},getElementById:id=>nodes[id]},LightweightCharts:{CandlestickSeries:{},createChart:()=>({applyOptions(){},addSeries:()=>({setData:r=>{shown=r;visible({from:0,to:50})}}),timeScale:()=>timeScale})},setTimeout:()=>1,clearTimeout:()=>{}});
 const base=Date.UTC(2025,0,1),width=3600000;
 function respond(count){const req=requests.at(-1),before=req.query.before??base;const bars=Array.from({length:count},(_,i)=>({time:before-(count-i)*width,open:2000,high:2001,low:1999,close:2000}));receive({source:parent,origin:'https://www.pipsepaisa.com',data:{type:'psp-gold-history-result',nonce,id:req.id,ok:true,page:{resolution:'60',priceBasis:'bid',live:false,bars,nextBefore:bars[0]?.time??null}}});}
 assert.equal(requests[0].query.limit,1000);
 respond(999);
 for(let i=0;i<99;i++){nodes.older.onclick();assert.equal(requests.at(-1).query.limit,1000);respond(1000);}
 assert.equal(shown.length,12000);assert.match(nodes.status.textContent,/99,999 candles/);nodes.older.onclick();assert.equal(requests.at(-1).query.limit,1);respond(1);
 assert.equal(shown.length,12000);assert.match(nodes.status.textContent,/100,000 candles/);assert.equal(nodes.status.dataset.renderWindow,'12000');assert.equal(requests.length,101);assert.equal(nodes.older.disabled,true);assert.match(nodes.status.textContent,/100,000 candle session limit reached/);
 nodes.older.onclick();assert.equal(requests.length,101);
 nodes.retry.onclick();respond(3);assert.equal(shown.length,3);assert.equal(nodes.older.disabled,false);
 nodes.older.onclick();respond(0);assert.equal(shown.length,3);assert.match(nodes.status.textContent,/no older candles returned/);assert.equal(nodes.older.disabled,true);

 // A near-edge range triggers one background request, without changing chart or status.
 nodes.retry.onclick();respond(1000);
 range={from:150,to:200};const priorStatus=nodes.status.textContent,priorRequests=requests.length;
 visible(range);visible(range);
 assert.equal(requests.length,priorRequests+1);assert.equal(shown.length,1000);assert.equal(nodes.status.textContent,priorStatus);
 respond(1000);assert.equal(shown.length,1000);assert.equal(nodes.status.textContent,priorStatus);
 range={from:10,to:60};visible(range);
 assert.equal(requests.length,priorRequests+1);assert.equal(shown.length,2000);assert.deepEqual({from:range.from,to:range.to},{from:1010,to:1060});
 // Crossing the edge while prefetch is in flight promotes that same request.
 range={from:100,to:150};visible(range);const promoted=requests.length;
 range={from:5,to:55};visible(range);assert.equal(requests.length,promoted);respond(1000);assert.equal(shown.length,3000);
 // Refresh invalidates a cached page and starts from the newest boundary.
 range={from:100,to:150};visible(range);respond(1000);assert.equal(shown.length,3000);
 nodes.retry.onclick();assert.equal(requests.at(-1).query.before,undefined);respond(1000);
 const beforeOlder=requests.length;nodes.older.onclick();assert.equal(requests.length,beforeOlder+1);respond(1000);assert.equal(shown.length,2000);

});

test('private local EV Gold history validates 100k cap and rejects conflicting data',async()=>{
 const {readFileSync}=await import('node:fs'),{runInNewContext}=await import('node:vm');
 const context={document:{getElementById:()=>null}};
 runInNewContext(readFileSync(new URL('../advancedcharts/local-gold-history.js',import.meta.url),'utf8'),context);
 const {parseEVGoldFiles}=context.PSPLocalGoldHistory,base=Date.UTC(2023,0,1)/1000;
 const rows=Array.from({length:100002},(_,i)=>({ts:base+i*300,o:2000,h:2002,l:1998,c:2001}));
 const result=parseEVGoldFiles([JSON.stringify(rows.slice(0,50001)),JSON.stringify(rows.slice(50000))],'5');
 assert.equal(result.unique,100002);assert.equal(result.duplicates,1);assert.equal(result.rows.length,100000);assert.equal(result.rows[0].time,base+600);assert.equal(result.rows.at(-1).time,base+100001*300);
 assert.throws(()=>parseEVGoldFiles([JSON.stringify([rows[0],{...rows[0],c:2002}])],'5'),/Conflicting duplicate/);
 assert.throws(()=>parseEVGoldFiles([JSON.stringify([{...rows[0],ts:base+1}])],'5'),/Invalid UTC/);
 assert.throws(()=>parseEVGoldFiles([JSON.stringify([{...rows[0],h:1999}])],'5'),/Invalid UTC/);
 assert.throws(()=>parseEVGoldFiles([JSON.stringify([{...rows[0],o:'2000'}])],'5'),/Invalid UTC/);
});

test('all nineteen live timeframe favorites round trip and unknown intervals are refused',()=>{const resolutions=['1','2','3','5','10','15','20','30','45','60','120','180','240','360','480','720','D','W','M'];const map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};const prefs=createOwnerPreferences({storage,owner:'owner-a',isCurrent:()=>true});assert.deepEqual(prefs.save({favoriteIntervals:[...resolutions,'7','invalid','60']}).favoriteIntervals,resolutions);assert.deepEqual(prefs.load().favoriteIntervals,resolutions);});

test('owner view settings are bounded and derived drawing visibility round trips',()=>{const p=validatePreferences({chartView:{timezone:'Asia/Kuala_Lumpur',up:'#123456',margin:99,verticalGrid:false,priceLine:false,crosshair:1,secret:'not stored'}});assert.equal(p.chartView.timezone,'Asia/Kuala_Lumpur');assert.equal(p.chartView.margin,40);assert.equal(p.chartView.verticalGrid,false);assert.equal(p.chartView.priceLine,false);assert.equal(p.chartView.secret,undefined);assert.equal(validatePreferences({chartView:{timezone:'bad',up:'bad'}}).chartView.timezone,'UTC');const resolutions=['1','2','3','5','10','15','20','30','45','60','120','180','240','360','480','720','D','W','M'];const row={id:'visible-all',kind:'rectangle',points:[{time:1000,price:2000},{time:1300,price:2010}],color:'#2962ff',style:{visibleResolutions:[...resolutions,'7','bad']}};assert.deepEqual(validateDrawings([row])[0].style.visibleResolutions,resolutions);});

test('bounded owner sidebar, reusable templates and alert preferences preserve only permitted fields',()=>{const a={id:'alert-1',symbol:'XAUUSD',resolution:'60',kind:'cross',value:4200,frequency:'once',expires:2000000000000,enabled:true,lastTrigger:0,message:'Test'};const p=validatePreferences({chartView:{bidAsk:true,previousClose:true,countdown:false},sidebar:{panel:'alerts',open:true,width:900},viewTemplates:[{id:'v1',name:'Test',settings:{timezone:'Asia/Kuala_Lumpur',bidAsk:true}},{id:'v1',name:'duplicate'}],studyTemplates:[{id:'s1',name:'Studies',indicators:[{kind:'SMA',length:20,color:'#2962ff',width:2},{kind:'invalid',length:20,color:'#2962ff'}]}],alerts:[a,{...a,id:'invalid',kind:'percent'},{...a,id:'invalid2',kind:'closed',resolution:'120'}],alertHistory:[{id:'h1',alertId:'alert-1',symbol:'XAUUSD',at:1900000000000,message:'Observed',price:4200}]});assert.equal(p.chartView.bidAsk,true);assert.equal(p.chartView.countdown,false);assert.equal(p.sidebar.width,460);assert.equal(p.viewTemplates.length,1);assert.equal(p.viewTemplates[0].settings.timezone,'Asia/Kuala_Lumpur');assert.equal(p.studyTemplates[0].indicators.length,1);assert.deepEqual(p.alerts.map(x=>x.id),['alert-1']);assert.equal(p.alertHistory[0].price,undefined);});

test('workspace autosave is owner-scoped, bounded, and separate from named layouts',()=>{
 const map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
 const a=createOwnerPreferences({storage,owner:'owner-a',isCurrent:()=>true}),b=createOwnerPreferences({storage,owner:'owner-b',isCurrent:()=>true});
 const snapshot={id:'workspace-autosave',name:'Last workspace',symbol:'XAUUSD',resolution:'120',chartType:'candles',theme:'dark',settings:{timezone:'Asia/Kuala_Lumpur'},indicators:[{kind:'SMA',length:20,color:'#2962ff',width:2,visible:true}],range:null,candles:[1],token:'private'};
 a.save({workspaceAutosave:true,workspaceSnapshot:snapshot,layouts:[{...snapshot,id:'named',name:'Named layout'}],activeLayout:'named'});
 const out=a.load();assert.equal(out.workspaceAutosave,true);assert.equal(out.workspaceSnapshot.resolution,'120');assert.equal(out.workspaceSnapshot.settings.timezone,'Asia/Kuala_Lumpur');assert.equal(out.workspaceSnapshot.candles,undefined);assert.equal(out.workspaceSnapshot.token,undefined);assert.equal(out.activeLayout,'named');assert.equal(out.layouts.length,1);assert.equal(b.load().workspaceSnapshot,undefined);
 assert.equal(validatePreferences({workspaceSnapshot:{...snapshot,id:'wrong'}}).workspaceSnapshot,undefined);
});

test('drawing group names survive storage validation without changing anchors or layer order',()=>{const rows=['a','b'].map((id,i)=>({id,kind:'horizontal',points:[{time:1704067200,price:2000+i}],color:'#2962ff',style:{groupName:'  Support and resistance  '}}));const valid=validateDrawings(rows);assert.deepEqual(valid.map(r=>r.id),['a','b']);assert.deepEqual(valid.map(r=>r.points),rows.map(r=>r.points));assert.ok(valid.every(r=>r.style.groupName==='Support and resistance'));assert.equal(validateDrawings([{...rows[0],style:{groupName:'x'.repeat(100)}}])[0].style.groupName.length,40);});

test('premium view preferences round-trip only approved booleans within the owner scope',()=>{const map=new Map(),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};const a=createOwnerPreferences({storage,owner:'owner-a',isCurrent:()=>true}),b=createOwnerPreferences({storage,owner:'owner-b',isCurrent:()=>true});a.save({theme:'dark',blackCanvas:true,favoriteToolbarVisible:false});assert.equal(a.load().blackCanvas,true);assert.equal(a.load().favoriteToolbarVisible,false);assert.equal(b.load().blackCanvas,undefined);assert.equal(validatePreferences({blackCanvas:'true',favoriteToolbarVisible:1}).blackCanvas,undefined);assert.equal(validatePreferences({favoriteToolbarVisible:1}).favoriteToolbarVisible,undefined);});

test('optional tick volume survives workspace layouts and study templates',()=>{const volume={kind:'Volume',length:20,color:'#2962ff',width:2,visible:false};const layout={id:'workspace-autosave',name:'Workspace',symbol:'XAUUSD',resolution:'60',chartType:'candles',theme:'dark',settings:{},indicators:[volume]};const p=validatePreferences({workspaceSnapshot:layout,studyTemplates:[{id:'volume',name:'Volume',indicators:[volume]}]});assert.deepEqual(p.workspaceSnapshot.indicators,[volume]);assert.deepEqual(p.studyTemplates[0].indicators,[volume]);});

test('volume styling and pane size are validated for layout and templates',()=>{const volume={kind:'Volume',length:20,color:'#2962ff',width:2,visible:false,paneSize:.45,upColor:'#123456',downColor:'#abcdef',opacity:.65,maVisible:false};const layout={id:'workspace-autosave',name:'Workspace',symbol:'XAUUSD',resolution:'60',chartType:'candles',theme:'dark',settings:{},indicators:[volume]};const p=validatePreferences({workspaceSnapshot:layout,studyTemplates:[{id:'volume',name:'Volume',indicators:[volume]}]});assert.deepEqual(p.workspaceSnapshot.indicators,[volume]);assert.deepEqual(p.studyTemplates[0].indicators,[volume]);const bad={...volume,paneSize:7,upColor:'red',opacity:2,maVisible:'false'};const cleaned=validatePreferences({studyTemplates:[{id:'volume',name:'Volume',indicators:[bad]}]}).studyTemplates[0].indicators[0];for(const key of ['paneSize','upColor','opacity','maVisible'])assert.equal(cleaned[key],undefined);});

test('indicator-specific parameters survive saved templates with bounded validation',()=>{const entry={kind:'MACD',length:20,color:'#2962ff',parameters:{fast:4,slow:8,signal:3,unauthorized:123}};const get=x=>validatePreferences({studyTemplates:[{id:'settings',name:'Settings',indicators:[x]}]}).studyTemplates[0].indicators[0].parameters;assert.deepEqual(get(entry),{fast:4,slow:8,signal:3});assert.deepEqual(get({...entry,parameters:{fast:40,slow:8,signal:999}}),{fast:12,slow:26,signal:9});assert.deepEqual(get({...entry,kind:'SAR',parameters:{start:.04,increment:.03,maximum:.3}}),{start:.04,increment:.03,maximum:.3});});

test('parameterized alerts preserve exact calculation identity and reject invalid signatures',()=>{const entry={id:'custom-macd',symbol:'XAUUSD',resolution:'60',kind:'indicator',value:1,indicator:'MACD:20:4,8,3',frequency:'once',expires:1799000000000,enabled:true};const get=indicator=>validatePreferences({alerts:[{...entry,indicator}]}).alerts;assert.equal(get(entry.indicator)[0].indicator,entry.indicator);assert.equal(get('MACD:20')[0].indicator,'MACD:20');assert.equal(get('MACD:20:12,26,9')[0].indicator,'MACD:20');assert.equal(get('MACD:20:40,8,3').length,0);assert.equal(get('SMA:20:4').length,0);});

test('candle countdown is switched on once in an existing workspace and a later choice is kept',()=>{
 const key='psp-private-chart-preferences-v1:owner-c',map=new Map([[key,JSON.stringify({version:1,theme:'dark',chartView:{grid:false,verticalGrid:false,countdown:false,up:'#123456'}})]]),storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)},a=createOwnerPreferences({storage,owner:'owner-c',isCurrent:()=>true});
 const first=a.load();assert.equal(first.chartView.countdown,true);assert.equal(first.chartView.grid,false);assert.equal(first.chartView.verticalGrid,false);assert.equal(first.chartView.up,'#123456');
 a.save({...first,chartView:{...first.chartView,countdown:false}});assert.equal(a.load().chartView.countdown,false);});

test('axis visibility survives drawing and default validation independently of Fibonacci text',()=>{
 const points=[{time:1000,price:2081.3},{time:2000,price:2089.1}];
 const row={id:'fib',kind:'fibonacci',color:'#2299aa',points,style:{priceLabels:false,levelLabels:'price'}};
 const [saved]=validateDrawings([row]);assert.equal(saved.style.priceLabels,false);
 assert.equal(saved.style.levelLabels,'price');
 assert.equal(validatePreferences({drawingDefaults:{fibonacci:saved}}).drawingDefaults.fibonacci.style.priceLabels,false);
 assert.ok(!Object.hasOwn(validateDrawings([{...row,style:{priceLabels:'false'}}])[0].style,'priceLabels'));
});
