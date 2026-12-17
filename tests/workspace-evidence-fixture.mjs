// Isolated browser fixture for the protected Advanced Charts workspace.
// Real frontend shell + real protected renderer. Authentication, storage, quotes and candles are controlled
// fixtures: nothing here is evidence of production authentication or genuine live market data.
import {readFile} from 'node:fs/promises';
import path from 'node:path';
export const ORIGIN='https://www.pipsepaisa.com';
const API='https://pipsepaisa-api.vercel.app/api/private-chart';
const WIDTH={'1m':60000,'5m':300000,'15m':900000,'30m':1800000,'1h':3600000,'4h':14400000,'1d':86400000};
const INSTRUMENTS=[
 {name:'XAUUSD',type:'Metals',description:'Gold / US Dollar',isActive:true,digits:2,tickSize:.01,contractSize:100,currency:'USD',base:3690,step:1.6},
 {name:'XAGUSD',type:'Metals',description:'Silver / US Dollar',isActive:true,digits:3,base:43.2,step:.03},
 {name:'EURUSD',type:'Forex',description:'Euro / US Dollar',isActive:true,digits:5,base:1.172,step:.0002},
 {name:'GBPUSD',type:'Forex',description:'British Pound / US Dollar',isActive:true,digits:5,base:1.335,step:.0003},
 {name:'BTCUSD',type:'Crypto',description:'Bitcoin / US Dollar',isActive:true,digits:2,base:91000,step:60}];
const meta=name=>INSTRUMENTS.find(x=>x.name===name);
function mulberry(seed){return()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
// The same index-from-latest walk is returned for every candidate, so before/after renders use equal candle inputs.
export function fixtureBars(name,interval,count=1000,now=Date.now(),{spikeAt=null}={}){
 const m=meta(name),w=WIDTH[interval];if(!m||!w)return null;
 const random=mulberry(m.name.length*7919+w/60000*31+m.name.charCodeAt(0)),scale=m.step*Math.sqrt(w/60000),end=Math.floor(now/w)*w,rows=[];
 let price=m.base,drift=0;const moves=[];
 for(let i=0;i<count;i++){if(i%37===0)drift=(random()-.5)*.5;moves.push([(random()-.5+drift*.35)*scale,random()*scale*.55,random()*scale*.55]);}
 // Walk backwards from the latest close so every timeframe ends at the same price level.
 for(let i=count-1;i>=0;i--){const [d,u,l]=moves[i],close=price,open=close-d;let high=Math.max(open,close)+u,low=Math.min(open,close)-l;if(spikeAt===count-1-i){high*=1.35;low*=.65;}
  rows.unshift({openTime:new Date(end-(count-1-i)*w).toISOString(),open,high,low,close,tickVolume:40+Math.round(random()*60),isOpen:i===count-1});price=open;}
 const round=v=>Number(v.toFixed(m.digits));return rows.map(r=>({...r,open:round(r.open),high:round(Math.max(r.high,r.open,r.close)),low:round(Math.min(r.low,r.open,r.close)),close:round(r.close)}));
}
export function fixtureTick(name,at=Date.now(),delta=0){const m=meta(name),half=m.step*.06;return {symbol:name,bid:Number((m.base+delta-half).toFixed(m.digits)),ask:Number((m.base+delta+half).toFixed(m.digits)),dayDiffPercent:.42,timestamp:new Date(at).toISOString(),marketState:'open',stale:false};}
const authScript=String.raw`window.supabase={createClient(){const load=()=>JSON.parse(sessionStorage.getItem('fixture-drawings')||'{}');
return {auth:{getSession:async()=>({data:{session:{access_token:'fixture.owner.token',user:{id:'owner'}}}}),getUser:async()=>({data:{user:{id:'owner'}}}),onAuthStateChange(fn){window.fixtureAuth=fn;return {data:{subscription:{unsubscribe(){}}}}}},
rpc:async()=>({error:true}),from(table){if(table!=='psp_private_chart_drawings')throw Error('Unexpected fixture table');const q={};return {select(){return this},eq(k,v){q[k]=v;return this},async maybeSingle(){const d=load()[q.user_id+':'+q.symbol+':'+q.resolution];return {data:d?{drawings:d}:null}},async upsert(row){const d=load();d[row.user_id+':'+row.symbol+':'+row.resolution]=row.drawings;sessionStorage.setItem('fixture-drawings',JSON.stringify(d));return {error:null};}}}};}};`;
// Hub double: failStarts simulates a provider outage; emit() delivers controlled events only.
const hubScript=`window.fixtureHubs=[];window.fixtureHubFailures=window.fixtureHubFailures||0;class Hub{constructor(){this.handlers={};this.calls=[];this.running=false;window.fixtureHubs.push(this)}on(k,fn){this.handlers[k]=fn}onclose(fn){this.closed=fn}onreconnecting(fn){this.reconnecting=fn}onreconnected(fn){this.reconnected=fn}async start(){if(window.fixtureHubFailures>0){window.fixtureHubFailures--;throw Error('fixture outage')}this.running=true}async stop(){const was=this.running;this.running=false;if(was)this.closed?.()}drop(){this.running=false;this.closed?.()}async invoke(name,...args){if(!this.running)throw Error('fixture closed');this.calls.push([name,...args]);}emit(k,v){if(this.running)this.handlers[k]?.(v)}}window.signalR={HubConnectionBuilder:class{withUrl(){return this}withAutomaticReconnect(){return this}build(){return new Hub()}}};`;
export async function openWorkspace(browser,{frontendRoot='.',renderWorkspace,viewport,theme='light',prefs={},vendor=process.env.FIXTURE_VENDOR||null,contextOptions={},bars=fixtureBars,htmlPatch=h=>h,hubFailures=0,respond=null,authExtra='',api=null,workspaceExtra={}}={}){
 const context=await browser.newContext({viewport,...contextOptions}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const cors={'access-control-allow-origin':'*','content-type':'application/json'},stats={quotes:0,history:0,workspace:0};
 await page.route(ORIGIN+'/**',async route=>{const p=new URL(route.request().url()).pathname;
  if(p==='/advancedcharts/')return route.fulfill({contentType:'text/html',body:(await readFile(path.join(frontendRoot,'advancedcharts/index.html'),'utf8')).replace(/<script defer src="https:\/\/cdn\.jsdelivr\.net[^"]+"><\/script>/,'<script src="/fixture-auth.js"></script>')});
  if(p==='/fixture-auth.js')return route.fulfill({contentType:'application/javascript',body:authScript+authExtra});
  if(/^\/(advancedcharts|development)\/[\w./-]+$/.test(p)&&!p.includes('..')){try{return await route.fulfill({contentType:p.endsWith('.css')?'text/css':'application/javascript',body:await readFile(path.join(frontendRoot,p),'utf8')});}catch{}}
  return route.abort();});
 // Injected before page scripts: request interception can race the opaque srcdoc preload scanner, and inlining
 // libraries would exceed the bounded protected response size that the shell deliberately enforces.
 const opaque=code=>"if(location.href==='about:srcdoc'){"+code+'}';
 await page.addInitScript({content:opaque(`window.fixtureHubFailures=${Number(hubFailures)};`+hubScript)});
 if(vendor)await page.addInitScript({content:opaque(await readFile(path.join(vendor,'lightweight-charts/dist/lightweight-charts.standalone.production.js'),'utf8')+';window.LightweightCharts=LightweightCharts;')});
 const strip=html=>{html=html.replace(/<script defer src="https:\/\/cdn\.jsdelivr\.net\/npm\/@microsoft\/signalr[^"]+"><\/script>/,'');return vendor?html.replace(/<script defer src="https:\/\/cdn\.jsdelivr\.net\/npm\/lightweight-charts[^"]+"><\/script>/,''):html;};
 await page.route('https://biquote.io/**',async r=>{const u=new URL(r.request().url()),parts=u.pathname.split('/').filter(Boolean);let data;
  if(parts[1]==='symbols'||parts[1]==='active')data=parts[2]?meta(parts[2]):INSTRUMENTS;
  else if(parts[2]==='ohlc'){stats.history++;const rows=u.searchParams.has('to')?[]:bars(parts[1],u.searchParams.get('interval'),Math.min(1000,Number(u.searchParams.get('limit'))||1000));if(!rows)return r.fulfill({status:400,headers:cors,json:{error:'fixture interval'}});data={symbol:parts[1],interval:u.searchParams.get('interval'),bars:rows};}
  else if(meta(parts[1])){stats.quotes++;data=fixtureTick(parts[1]);}else return r.fulfill({status:404,headers:cors,json:{error:'fixture only'}});
  return r.fulfill({status:200,headers:cors,json:data});});
 await page.route(API,async r=>{const req=r.request(),headers={'access-control-allow-origin':ORIGIN,'access-control-allow-headers':'authorization, content-type','access-control-allow-methods':'POST, OPTIONS'};
  if(req.method()==='OPTIONS')return r.fulfill({status:204,headers});const m=req.postDataJSON(),own=await api?.(m,req);if(own)return r.fulfill({headers,...own}).catch(()=>{});if(m.mode==='check')return r.fulfill({status:200,headers,json:{allowed:true}});stats.workspace++;
  const html=htmlPatch(strip(renderWorkspace(ORIGIN,m.nonce)).replace('const drawingSession=createDrawingSession();','const drawingSession=createDrawingSession();window.fixtureDraw=drawingSession;').replace("const chart=createPineChart(document.getElementById('chart'));","const chart=createPineChart(document.getElementById('chart'));window.fixtureChart=chart;").replace(/(function createPineChart\(root\)\{\s*const chart=)(createChart\()/,"$1window.fixtureNative=$2"));
  if(respond){const custom=respond({html,nonce:m.nonce,request:stats.workspace});if(custom)return r.fulfill({headers,...custom});}
  return r.fulfill({status:200,headers,json:{html,centralHistoryAvailable:false,...workspaceExtra}});});
 const value={version:1,theme,favoriteTools:[],favoriteIntervals:['1','5','15','30','60','240','D'],favoriteSymbols:[],recentSymbols:[],watchlists:[],activeWatchlist:null,layouts:[],activeLayout:null,...prefs};
 const prefsModule=await readFile(path.join(frontendRoot,'advancedcharts/owner-preferences.mjs'),'utf8');const key=/['"`](psp-private-chart-preferences[^'"`]*)['"`]/.exec(prefsModule)?.[1]??null;
 await page.addInitScript(({value,key})=>{if(location.hostname!=='www.pipsepaisa.com'||!key)return;for(const id of ['owner','owner-pane-2','owner-pane-3','owner-pane-4'])if(!localStorage.getItem(key+id))localStorage.setItem(key+id,JSON.stringify(value));},{value,key});
 await page.goto(ORIGIN+'/advancedcharts/');
 const pane=i=>page.frameLocator('#private-chart-host iframe:nth-child('+i+')');
 const ready=async i=>{await pane(i).locator('#history-status[data-state="available"]').waitFor({state:'attached',timeout:45000});await pane(i).locator('.drawing-note').filter({hasText:'Cloud saved'}).waitFor({state:'attached',timeout:30000});};
 const body=i=>pane(i).locator('body');
 const stream=i=>body(i).evaluate((_,{step})=>{clearInterval(window.fixtureStream);window.fixtureStream=setInterval(()=>{for(const hub of window.fixtureHubs){if(!hub.running)continue;const names=hub.calls.filter(c=>c[0]==='Subscribe').flatMap(c=>c[1]);for(const n of new Set(names)){const t=step[n];if(t)hub.emit('ReceiveTick',{...t,timestamp:new Date().toISOString()});}}},250);},{step:Object.fromEntries(INSTRUMENTS.map(m=>[m.name,fixtureTick(m.name)]))});
 // Hourly candles keep pixel checks independent of a new one-minute candle arriving during the test.
 const hourly=async i=>{await body(i).evaluate(()=>{const select=document.getElementById('resolution');select.value='60';select.dispatchEvent(new Event('change'));});await pane(i).locator('#displayed-timeframe[data-displayed-resolution="60"]').waitFor({state:'attached'});await ready(i);await page.waitForTimeout(400);};
 return {page,context,errors,stats,pane,body,ready,stream,hourly};
}
